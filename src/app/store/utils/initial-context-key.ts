import type { ClientContext } from '@server/services';
import type { InjectionKey } from 'vue';

export const initialContextKey: InjectionKey<ClientContext> =
  Symbol('initialContext');
