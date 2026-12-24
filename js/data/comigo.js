// O que esta pessoa pegou e ainda não devolveu, guardado só neste celular (o aluno não tem conta).
// É um lembrete para devolver com um toque; o estoque de verdade é sempre o do banco.

import { emTeste } from '../config/app-config.js';
import { anotarRegistro } from '../core/comigo.js';

const CHAVE = emTeste ? 'labestoque:comigo-teste' : 'labestoque:comigo';

export function lerComigo() {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch { return []; }
}
const gravar = (lista) => { try { localStorage.setItem(CHAVE, JSON.stringify(lista)); } catch { /* sem espaço */ } };

export const anotarComigo = (mov, sinal = 1) => gravar(anotarRegistro(lerComigo(), mov, sinal));
export const limparComigo = () => gravar([]);
