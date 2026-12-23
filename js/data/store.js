// Escolhe o adaptador: Firebase se houver configuração; sem ela, ou com o site em teste (config/app-config.js), dados locais.
import { firebaseConfig, useEmulators } from '../config/firebase-config.js';
import { emTeste } from '../config/app-config.js';

let promessa;

export function getStore() {
  if (!promessa) {
    promessa = (async () => {
      if (firebaseConfig && !emTeste) {
        const { createFirebaseStore } = await import('./firebase-store.js');
        return createFirebaseStore(firebaseConfig, { useEmulators });
      }
      const { createLocalStore } = await import('./local-store.js');
      return createLocalStore();
    })();
  }
  return promessa;
}
