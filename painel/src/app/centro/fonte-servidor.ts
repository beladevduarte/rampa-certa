import { HubConnectionBuilder, LogLevel } from '@microsoft/signalr';
import { Fonte, Ouvinte } from './fonte';
import { Comando, Planta, Quadro, Resultado } from './modelos';

const espera = (ms: number) => new Promise((pronto) => setTimeout(pronto, ms));

export class FonteServidor extends Fonte {
  async iniciar(ouvinte: Ouvinte): Promise<void> {
    const conexao = new HubConnectionBuilder()
      .withUrl('tempo-real')
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: (r) => Math.min(500 * 2 ** r.previousRetryCount, 5000) })
      .configureLogging(LogLevel.None)
      .build();

    conexao.on('quadro', (quadro: Quadro) => ouvinte.quadro(quadro));
    conexao.onreconnecting(() => ouvinte.conexao(false));
    conexao.onreconnected(() => ouvinte.conexao(true));

    // O wi-fi do galpão cai: insiste até o servidor responder.
    for (;;) {
      try {
        const resposta = await fetch('api/planta');
        if (!resposta.ok) throw new Error(resposta.statusText);
        ouvinte.planta((await resposta.json()) as Planta);
        await conexao.start();
        ouvinte.conexao(true);
        return;
      } catch {
        ouvinte.conexao(false);
        await espera(2000);
      }
    }
  }

  async executar(comando: Comando): Promise<Resultado> {
    const resposta = await fetch('api/comandos', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(comando),
      keepalive: true,
    });
    if (!resposta.ok && resposta.status !== 409) throw new Error(resposta.statusText);
    return resposta.json();
  }
}
