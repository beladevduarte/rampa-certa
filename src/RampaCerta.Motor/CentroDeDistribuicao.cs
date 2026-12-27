using RampaCerta.Motor.Simulacao;
using RampaCerta.Motor.Triagem;

namespace RampaCerta.Motor;

/// <summary>
/// Junta triagem, esteira e equipe. Não é seguro para várias threads: quem hospeda
/// (servidor ou navegador) garante uma chamada por vez.
/// </summary>
public sealed class CentroDeDistribuicao
{
    public const int CapacidadeDaGaiola = 24;
    public const int MetaPorHora = 2_600;
    private const int RampaConferencia = 12;
    private const int CapacidadeConferencia = 20;
    private static readonly TimeSpan Passo = TimeSpan.FromMilliseconds(100);

    /// <summary>A capital recebe mais volume, por isso começa com duas rampas.</summary>
    private static readonly string[] DestinosIniciais =
        ["SPC", "GSP", "ISP", "RJE", "MGE", "PSC", "RGS", "COE", "NDE", "NOR", "SPC"];

    private readonly Triador _triador;
    private readonly EsteiraSimulada _esteira;
    private readonly EquipeVirtual _equipe;
    private readonly Random _sorteio;
    private DateTimeOffset _mudancaDaEsteira;
    private DateTimeOffset? _lotadaDesde;
    private DateTimeOffset? _leitorRuimDesde;
    private DateTimeOffset? _ajudaConferencia;
    private TimeSpan _sobra;

    public CentroDeDistribuicao(DateTimeOffset inicio, int semente, IReadOnlyDictionary<int, string>? destinos = null)
    {
        Agora = _mudancaDaEsteira = inicio;
        _sorteio = new Random(semente);

        var ceps = TabelaDeCeps.Brasil;
        var iniciais = DestinosIniciais.Select(codigo => ceps.DestinoPorCodigo(codigo)!).ToArray();
        var escolhidos = iniciais.Select((padrao, i) =>
            destinos?.GetValueOrDefault(i + 1) is { } codigo ? ceps.DestinoPorCodigo(codigo) ?? padrao : padrao).ToArray();
        // Destinos salvos que deixariam algum sem rampa não servem: a esteira entupiria.
        if (ceps.Destinos.Except(escolhidos).Any()) escolhidos = iniciais;
        var rampas = escolhidos.Select((destino, i) => new Rampa(i + 1, destino, CapacidadeDaGaiola, inicio));

        _triador = new Triador(ceps, rampas, RampaConferencia, CapacidadeConferencia);
        _esteira = new EsteiraSimulada(_triador, Tracado.Padrao, _sorteio);
        _equipe = new EquipeVirtual(this, _triador, _sorteio);
    }

    public DateTimeOffset Agora { get; private set; }
    public bool ConferenciaAssumida { get; private set; }
    public Triador Triador => _triador;
    public EsteiraSimulada Esteira => _esteira;

    public event Action<GaiolaFechada>? GaiolaFechada;

    internal string? CepImpresso(string etiqueta) => _esteira.CepImpresso(etiqueta);

    /// <summary>Avança em passos fixos, para o resultado não depender de quem chama.</summary>
    public void Avancar(TimeSpan intervalo)
    {
        _sobra += intervalo;
        for (; _sobra >= Passo; _sobra -= Passo)
        {
            Agora += Passo;
            _esteira.Avancar(Passo, Agora);
            _equipe.Avancar(Agora);
            _lotadaDesde = _esteira.Lotada ? _lotadaDesde ?? Agora : null;
            _leitorRuimDesde = _triador.FalhasDeLeitura > 0.2 ? _leitorRuimDesde ?? Agora : null;
        }
    }

    public Resultado Executar(Comando comando) => comando.Tipo switch
    {
        TipoComando.PararEsteira => LigarEsteira(false),
        TipoComando.LigarEsteira => LigarEsteira(true),
        TipoComando.ResolverConferencia => ResolverConferencia(comando),
        TipoComando.SepararDevolucao => SepararDevolucao(comando),
        TipoComando.Simular => Simular(comando.Evento),
        _ when comando.Rampa == RampaConferencia => NaConferencia(comando.Tipo),
        _ when comando.Rampa is { } n && _triador.Rampa(n) is { } rampa => NaRampa(rampa, comando),
        _ => Resultado.Recusado("Essa rampa não existe."),
    };

    private Resultado LigarEsteira(bool ligar)
    {
        if (_esteira.Ligada == ligar)
            return Resultado.Recusado(ligar ? "A esteira já está ligada." : "A esteira já está parada.");
        _esteira.Ligar(ligar);
        _mudancaDaEsteira = Agora;
        return Resultado.Feito(ligar ? "Esteira ligada." : "Esteira parada.");
    }

    private Resultado NaRampa(Rampa rampa, Comando comando)
    {
        switch (comando.Tipo)
        {
            case TipoComando.FecharGaiola:
                if (rampa.Estado == EstadoRampa.Travada) return Resultado.Recusado("Destrave a rampa antes de fechar a gaiola.");
                if (rampa.Estado == EstadoRampa.TrocandoGaiola) return Resultado.Recusado("Essa gaiola já foi fechada.");
                if (rampa.Errados.Count > 0) return Resultado.Recusado("Tire o pacote errado antes de fechar a gaiola.");
                if (rampa.Quantidade == 0) return Resultado.Recusado("A gaiola está vazia.");
                var gaiola = rampa.FecharGaiola(Agora);
                GaiolaFechada?.Invoke(gaiola);
                return Resultado.Feito($"Gaiola fechada com {gaiola.Quantidade} pacotes. Coloque uma nova.");

            case TipoComando.ColocarGaiolaNova:
                if (rampa.Estado != EstadoRampa.TrocandoGaiola) return Resultado.Recusado("Feche a gaiola atual primeiro.");
                rampa.ColocarGaiolaNova(Agora);
                return Resultado.Feito($"Rampa {rampa.Numero} recebendo de novo.");

            case TipoComando.TravarRampa:
                if (rampa.Estado == EstadoRampa.Travada) return Resultado.Recusado("A rampa já está travada.");
                rampa.Travar(Agora);
                return Resultado.Feito($"Rampa {rampa.Numero} travada. Nada mais cai aqui.");

            case TipoComando.DestravarRampa:
                if (rampa.Estado != EstadoRampa.Travada) return Resultado.Recusado("A rampa não está travada.");
                rampa.Destravar(Agora);
                return Resultado.Feito($"Rampa {rampa.Numero} liberada.");

            case TipoComando.TrocarDesviador:
                if (rampa.Desviador.Estado == EstadoDesviador.Bom) return Resultado.Recusado("Esse desviador está bom.");
                rampa.Desviador.Trocar();
                _esteira.TrocarDesviador(rampa.Numero);
                return Resultado.Feito($"Desviador da rampa {rampa.Numero} trocado.");

            case TipoComando.PedirAjuda:
                rampa.PedirAjuda(Agora);
                return Resultado.Feito("Ajuda chamada.");

            case TipoComando.EncerrarAjuda:
                rampa.EncerrarAjuda();
                return Resultado.Feito("Chamado encerrado.");

            case TipoComando.AssumirRampa:
                rampa.Assumir(true);
                return Resultado.Feito($"Você está na rampa {rampa.Numero}.");

            case TipoComando.LiberarRampa:
                rampa.Assumir(false);
                return Resultado.Feito($"Você saiu da rampa {rampa.Numero}.");

            case TipoComando.DevolverErrado:
                if (comando.Etiqueta is null || rampa.RetirarErrado(comando.Etiqueta) is not { } errado)
                    return Resultado.Recusado("Esse pacote não está mais na rampa.");
                _esteira.Devolver(errado.Etiqueta, errado.CepLido ?? "", errado.PesoGramas);
                return Resultado.Feito("Pacote de volta na esteira.");

            case TipoComando.MudarDestino:
                return MudarDestino(rampa, comando.Destino);

            default:
                return Resultado.Recusado("Essa ação não vale para rampa.");
        }
    }

    private Resultado MudarDestino(Rampa rampa, string? codigo)
    {
        if (codigo is null || _triador.Ceps.DestinoPorCodigo(codigo) is not { } destino)
            return Resultado.Recusado("Esse destino não existe.");
        if (rampa.Destino == destino) return Resultado.Recusado($"A rampa {rampa.Numero} já é de {destino.Nome}.");
        // Pacote sem rampa lota a conferência, volta para a esteira e em minutos para o centro inteiro.
        if (!_triador.Rampas.Any(r => r != rampa && r.Destino == rampa.Destino))
            return Resultado.Recusado($"A rampa {rampa.Numero} é a única de {rampa.Destino!.Nome}. Abra outra antes.");
        if (rampa.Quantidade > 0 || rampa.Errados.Count > 0)
            return Resultado.Recusado($"Feche a gaiola da rampa {rampa.Numero} antes de mudar o destino.");
        rampa.MudarDestino(destino);
        return Resultado.Feito($"Rampa {rampa.Numero} agora é {destino.Nome}.");
    }

    private Resultado NaConferencia(TipoComando tipo)
    {
        switch (tipo)
        {
            case TipoComando.AssumirRampa:
                ConferenciaAssumida = true;
                return Resultado.Feito("Você está na conferência.");
            case TipoComando.LiberarRampa:
                ConferenciaAssumida = false;
                return Resultado.Feito("Você saiu da conferência.");
            case TipoComando.PedirAjuda:
                _ajudaConferencia ??= Agora;
                return Resultado.Feito("Ajuda chamada.");
            case TipoComando.EncerrarAjuda:
                _ajudaConferencia = null;
                return Resultado.Feito("Chamado encerrado.");
            default:
                return Resultado.Recusado("Essa ação não vale para a conferência.");
        }
    }

    private Resultado ResolverConferencia(Comando comando)
    {
        if (!Cep.TentarLer(comando.Cep, out var cep)) return Resultado.Recusado("CEP incompleto. São 8 números.");
        if (_triador.Ceps.Localizar(cep) is not { } destino) return Resultado.Recusado($"Nenhuma rota atende o CEP {cep}.");
        if (comando.Etiqueta is null || _triador.RetirarDaConferencia(comando.Etiqueta) is not { } pacote)
            return Resultado.Recusado("Esse pacote não está mais na conferência.");
        _esteira.Devolver(pacote.Etiqueta, cep.ToString(), pacote.PesoGramas);
        return Resultado.Feito($"Pacote na esteira para {destino.Nome}.");
    }

    private Resultado SepararDevolucao(Comando comando)
    {
        if (comando.Etiqueta is null || _triador.RetirarDaConferencia(comando.Etiqueta) is null)
            return Resultado.Recusado("Esse pacote não está mais na conferência.");
        _esteira.Descartar(comando.Etiqueta);
        return Resultado.Feito("Pacote separado para devolução.");
    }

    private Resultado Simular(EventoSimulado? evento)
    {
        switch (evento)
        {
            case EventoSimulado.Pico:
                _esteira.PicoAte = Agora.AddSeconds(90);
                return Resultado.Feito("Pico de chegada por 90 segundos.");
            case EventoSimulado.LeitorSujo:
                _esteira.LeitorSujoAte = Agora.AddSeconds(60);
                return Resultado.Feito("Leitor sujo por 60 segundos.");
            case EventoSimulado.RampaErrada:
                _esteira.ErrarProximoDesvio = true;
                return Resultado.Feito("O próximo desvio vai errar a rampa.");
            case EventoSimulado.RampaTravada:
                var livres = _triador.Rampas.Where(r => r.Estado == EstadoRampa.Livre).ToList();
                if (livres.Count == 0) return Resultado.Recusado("Nenhuma rampa livre para travar.");
                var rampa = livres[_sorteio.Next(livres.Count)];
                rampa.Travar(Agora);
                return Resultado.Feito($"A rampa {rampa.Numero} travou.");
            case EventoSimulado.DesviadorGasto:
                // A rampa de mais movimento, para o desgaste aparecer logo.
                var usada = _triador.Rampas.Where(r => r.Desviador.Estado == EstadoDesviador.Bom && _triador.EncheEm(r, Agora) is not null)
                    .MaxBy(r => _triador.Metricas.PorHora(Agora, r.Numero));
                if (usada is null) return Resultado.Recusado("Nenhuma rampa recebendo agora.");
                _esteira.GastarDesviador(usada.Numero);
                return Resultado.Feito($"O desviador da rampa {usada.Numero} começou a gastar.");
            case EventoSimulado.EquipeLigada:
            case EventoSimulado.EquipeDesligada:
                _equipe.Ligada = evento == EventoSimulado.EquipeLigada;
                return Resultado.Feito(_equipe.Ligada ? "Equipe virtual de volta." : "Equipe virtual parou. Agora é com você.");
            default:
                return Resultado.Recusado("Simulação desconhecida.");
        }
    }

    public Planta Planta { get; } = new(
        EsteiraSimulada.Velocidade, MetaPorHora, Desviador.Normal, Desviador.Limite, RampaConferencia,
        new(Tracado.Padrao.Reta, Tracado.Padrao.Curva, Tracado.Padrao.Comprimento,
            Tracado.Padrao.Entrada, Tracado.Padrao.Leitor, Tracado.Padrao.Rampas),
        [.. TabelaDeCeps.Brasil.Destinos], TabelaDeCeps.Brasil.Faixas);

    public Quadro Fotografar() => new(
        Agora, _esteira.Ligada,
        [.. _esteira.Caixas.Select(c => new QuadroCaixa(
            c.Etiqueta, Math.Round(c.Posicao, 2), c.Alvo, c.Lida, c.Voltas, c.PesoGramas))],
        [.. _triador.Rampas.Select(r => new QuadroRampa(
            r.Numero, r.Destino!, r.Estado, r.Quantidade, r.Capacidade, r.PesoGramas, r.Desde, r.Assumida,
            r.AjudaDesde is not null, [.. r.Errados], _triador.Metricas.PorHora(Agora, r.Numero),
            _esteira.Ligada && _triador.EncheEm(r, Agora) is { } falta ? (int)falta.TotalSeconds : null,
            new(r.Desviador.Estado, r.Desviador.Milissegundos, r.Desviador.PacotesAteOLimite)))],
        new(CapacidadeConferencia, ConferenciaAssumida, _ajudaConferencia is not null,
            [.. _triador.Conferencia.Select(p => new QuadroPacoteConferencia(
                p.Etiqueta, p.Motivo, p.CepLido, _esteira.CepImpresso(p.Etiqueta), p.PesoGramas, p.Desde))]),
        Alertas(),
        new(_triador.Metricas.PorHora(Agora), Math.Round(_triador.Metricas.DePrimeira, 3),
            _triador.Metricas.Total, _triador.Metricas.Erros, _esteira.Fila, _esteira.Caixas.Count, _esteira.Lotacao,
            _triador.Metricas.PorMinuto(Agora, 20)),
        _triador.Metricas.VoltasPorCausa(Agora),
        [.. _esteira.DesviosRecentes.Select(d => new QuadroDesvio(d.Sequencia, d.Etiqueta, d.Rampa))],
        new(_equipe.Ligada, Agora < _esteira.PicoAte, Agora < _esteira.LeitorSujoAte));

    /// <summary>Os alertas saem do estado atual, então nunca sobra aviso de problema já resolvido.</summary>
    private List<Alerta> Alertas()
    {
        var alertas = new List<Alerta>();
        void Avisar(string chave, NivelAlerta nivel, int? rampa, string titulo, string acao, DateTimeOffset desde) =>
            alertas.Add(new(chave, nivel, rampa, titulo, acao, desde));

        if (!_esteira.Ligada)
            Avisar("parada", NivelAlerta.Agora, null, "Esteira parada", "Confira se está seguro e ligue de novo", _mudancaDaEsteira);
        if (_lotadaDesde is { } lotada)
            Avisar("lotada", NivelAlerta.Agora, null, "Esteira lotada", "Feche as gaiolas cheias para dar vazão", lotada);
        if (_leitorRuimDesde is { } leitor)
            Avisar("leitor", NivelAlerta.Agora, null, "Leitor falhando", "Limpe a lente do leitor", leitor);

        foreach (var rampa in _triador.Rampas)
        {
            var n = rampa.Numero;
            if (rampa.AjudaDesde is { } ajuda)
                Avisar($"ajuda-{n}", NivelAlerta.Agora, n, "Pediram ajuda", "Vá até a rampa", ajuda);
            if (rampa.Errados.Count > 0)
                Avisar($"errado-{n}", NivelAlerta.Agora, n, "Pacote errado", "Tire o pacote e devolva à esteira", rampa.Errados[0].Desde);

            if (rampa.Desviador.Estado == EstadoDesviador.NoLimite)
                Avisar($"desviador-{n}", NivelAlerta.Agora, n, "Desviador no limite", "Troque a peça para a rampa voltar", rampa.Desviador.LentoDesde!.Value);
            else if (rampa.Desviador.Estado == EstadoDesviador.Lento)
                Avisar($"desviador-{n}", NivelAlerta.Logo, n, "Desviador lento",
                    rampa.Desviador.PacotesAteOLimite is { } restam ? $"Troque antes de {restam} pacotes" : "Troque a peça antes que pare", rampa.Desviador.LentoDesde!.Value);

            if (rampa.Estado == EstadoRampa.Travada)
                Avisar($"travada-{n}", NivelAlerta.Agora, n, "Rampa travada", "Solte o que prendeu e libere", rampa.Desde);
            else if (rampa.Estado == EstadoRampa.Cheia)
                Avisar($"cheia-{n}", NivelAlerta.Agora, n, "Gaiola cheia", "Feche e troque a gaiola", rampa.Desde);
            else if (rampa.Estado == EstadoRampa.TrocandoGaiola)
                Avisar($"troca-{n}", NivelAlerta.Logo, n, "Sem gaiola", "Coloque uma gaiola nova", rampa.Desde);
        }

        if (_ajudaConferencia is { } pedido)
            Avisar("ajuda-conferencia", NivelAlerta.Agora, RampaConferencia, "Pediram ajuda", "Vá até a conferência", pedido);
        if (_triador.Conferencia.Count >= 5)
            Avisar("conferencia", _triador.Conferencia.Count >= 15 ? NivelAlerta.Agora : NivelAlerta.Logo, RampaConferencia,
                $"{_triador.Conferencia.Count} pacotes na conferência", "Digite o CEP e devolva à esteira", _triador.Conferencia[0].Desde);

        return [.. alertas.OrderBy(a => a.Nivel).ThenBy(a => a.Desde)];
    }
}
