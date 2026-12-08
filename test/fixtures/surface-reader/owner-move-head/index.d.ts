// The same SDK with a same-name re-export shallower than the namespace's: `Widget` reaches `Kit.Widget`.
export * as Kit from './kit';
export { Widget } from './kit';
