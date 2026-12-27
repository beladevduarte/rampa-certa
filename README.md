# Rampa Certa

Triagem automática de pacotes para centro de distribuição. O leitor lê a etiqueta na esteira, o sistema encontra o destino pelo CEP e aciona o desviador da rampa certa. Quem trabalha na rampa acompanha tudo em um painel feito para ser entendido de longe e usado com pressa.

C# e .NET 10, SignalR, Entity Framework Core, Angular 22 e Three.js.

**[Abrir a demonstração](https://beladevduarte.github.io/rampa-certa/)**, que roda no navegador, sem instalar nada.

![Tela da esteira, com as 12 rampas e a lista do que precisa de alguém](docs/esteira.jpg)

A esteira deste repositório é simulada: nenhum equipamento real foi conectado.

## O que o sistema resolve

| Situação | O que acontece |
| --- | --- |
| Etiqueta que não lê | O pacote dá mais uma volta para uma segunda leitura. Se falhar de novo, vai para a conferência. |
| Gaiola cheia, travada ou em troca | O pacote continua na esteira e tenta de novo, até três passagens. |
| Destino com muito volume | Pode usar duas rampas. O sistema enche uma e guarda a outra para a hora da troca. |
| Gaiola encheu entre o leitor e a rampa | A decisão é conferida outra vez no instante do desvio. |
| Pacote caiu na rampa errada | O sensor percebe, a rampa para de receber e a tela diz qual pacote tirar e qual é a rampa dele. |
| Esteira lotada | A entrada fecha antes de entupir. |
| CEP sem rota | Vai direto para a conferência. |
| Troca que deixaria um destino sem rampa | É recusada: sem saída, os pacotes dele voltariam para a esteira até parar tudo. |
| Desviador gasto | A resposta fica lenta antes de falhar. O sistema avisa com a rampa funcionando e diz quantos pacotes ainda passam. No limite, a rampa para de receber em vez de errar. |
| Painel com o wi-fi ruim | Perde os quadros do meio, sem atrasar a esteira nem os outros painéis. |

## As telas

**Esteira.** Visão geral para a supervisão ou para uma TV no galpão: ritmo, rampas ao vivo e uma lista do que precisa de alguém agora.

**Minha rampa.** Uma tarefa por vez, com um botão grande. A tela muda de cor, toca um som e vibra quando a rampa precisa da pessoa.

![Tela da rampa pedindo para tirar um pacote que caiu no lugar errado](docs/rampa.jpg)

**Conferência.** A pessoa digita o CEP e a rampa aparece antes de confirmar. Funciona só com teclado e com leitor de mão USB.

**Destinos.** Troca o destino de uma rampa. Como uma gaiola leva um destino só, a atual é fechada antes.

**Análise.** Por que pacotes deram mais uma volta na última hora, com a rampa mais afetada e o que fazer. Mostra também quais gaiolas enchem primeiro e o tempo de resposta de cada desviador.

![Tela de análise, com as causas das voltas extras, a previsão das gaiolas e os desviadores](docs/analise.jpg)

Algumas escolhas de quem pensou no uso:

- A cor da rampa indica o corredor, nunca um problema. Verde, amarelo e vermelho ficam só para o estado, sempre com o texto junto.
- Parar a esteira é imediato. Ligar de novo pede confirmação.
- O ritmo é medido por rampa. Não há ranking de pessoas.

## Como funciona

```mermaid
flowchart LR
  subgraph Motor["RampaCerta.Motor (C# puro)"]
    E[Esteira simulada] -- "leitura, desvio, chegada" --> T[Triador]
  end
  Motor --> A["RampaCerta.Api<br>ASP.NET Core, SignalR, SQLite"]
  Motor --> N["RampaCerta.Navegador<br>WebAssembly"]
  A -- "5 quadros por segundo" --> P[Painel Angular]
  N --> P
```

O `Triador` toma as decisões e não conhece a esteira. Ele recebe quatro avisos: pacote lido, pacote chegando ao desviador, tempo que o desviador levou para agir e pacote confirmado na rampa. Hoje quem avisa é o simulador; um CLP entraria no mesmo lugar.

O motor não depende de servidor, relógio ou banco. Avança em passos fixos de 100 ms com sorteio por semente, então o mesmo começo leva sempre ao mesmo resultado. Isso permite testar horas de operação em segundos e rodar o mesmo código C# no servidor e, compilado para WebAssembly, no navegador.

Na API, o laço da esteira e os comandos do painel usam a mesma trava, e as gravações passam por uma fila para o banco não segurar a esteira. Comando recusado por regra responde `409` com o motivo em português.

| Rota | Para quê |
| --- | --- |
| `GET /api/planta` | Medidas, destinos e faixas de CEP |
| `GET /api/quadro` | Situação atual |
| `POST /api/comandos` | Todas as ações do painel |
| `GET /api/gaiolas` | Gaiolas fechadas |
| `GET /api/acoes` | Registro das ações, por rampa e horário |
| `/tempo-real` | SignalR, evento `quadro` |

## Rodar

Precisa do .NET 10 e do Node 24.

```sh
dotnet run --project src/RampaCerta.Api
```

Em outro terminal:

```sh
cd painel
npm install
npm start
```

O painel abre em `http://localhost:4200`. Para rodar sem servidor, com o motor no navegador, use `npm run demo`.

## Testes

```sh
dotnet test testes/RampaCerta.Testes
cd painel && npm test
```

Um dos testes simula quatro horas de operação, com três sementes diferentes, e exige zero pacotes na rampa errada. Outro compara a previsão de cada gaiola com a hora em que ela encheu de verdade: em 702 previsões, feitas com a gaiola pela metade, o erro mediano ficou perto de 20%. Outros cobrem a API com banco e SignalR de verdade, inclusive reiniciar o servidor e manter os destinos trocados.

## Limites

- Não há login. Para uso real, trocar destinos e ligar a esteira precisariam de permissão.
- O estado da esteira vive na memória de um servidor só. No banco ficam as gaiolas, as ações e os destinos.
- O botão de parar é um comando de software e não substitui a parada de emergência física.
- O desgaste do desviador é simulado. Os tempos (120 ms normal, 200 ms no limite) são valores de exemplo, não de um fabricante.
- As faixas de CEP seguem a divisão geral por estado e não cobrem exceções.

## Licença

Todos os direitos reservados. O código está público para leitura e avaliação; para reutilizar, peça autorização. Veja o arquivo [LICENSE](LICENSE).
