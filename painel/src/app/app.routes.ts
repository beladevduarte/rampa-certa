import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', title: 'Esteira | Rampa Certa', loadComponent: () => import('./telas/esteira').then((m) => m.TelaEsteira) },
  { path: 'rampa', title: 'Escolher rampa | Rampa Certa', loadComponent: () => import('./telas/escolher-rampa').then((m) => m.TelaEscolherRampa) },
  { path: 'rampa/:numero', title: 'Minha rampa | Rampa Certa', loadComponent: () => import('./telas/rampa').then((m) => m.TelaRampa) },
  { path: 'conferencia', title: 'Conferência | Rampa Certa', loadComponent: () => import('./telas/conferencia').then((m) => m.TelaConferencia) },
  { path: 'destinos', title: 'Destinos | Rampa Certa', loadComponent: () => import('./telas/destinos').then((m) => m.TelaDestinos) },
  { path: 'analise', title: 'Análise | Rampa Certa', loadComponent: () => import('./telas/analise').then((m) => m.TelaAnalise) },
  { path: '**', redirectTo: '' },
];
