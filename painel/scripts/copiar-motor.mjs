// Compila o motor em WebAssembly e deixa em public/motor para a demonstração.
import { execSync } from 'node:child_process';
import { cpSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const projeto = join(import.meta.dirname, '../../src/RampaCerta.Navegador');
const origem = join(projeto, 'bin/publicado/wwwroot/_framework');
const destino = join(import.meta.dirname, '../public/motor');

rmSync(join(projeto, 'bin/publicado'), { recursive: true, force: true });
execSync(`dotnet publish "${projeto}" -c Release -v q -o "${join(projeto, 'bin/publicado')}"`, { stdio: 'inherit' });

rmSync(destino, { recursive: true, force: true });
cpSync(origem, destino, { recursive: true });
for (const arquivo of readdirSync(destino)) if (/\.(br|gz)$/.test(arquivo)) rmSync(join(destino, arquivo));
console.log('Motor copiado para public/motor.');
