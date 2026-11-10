/**
 * Raised when a runtime or driver template names a slot the writer has no text for.
 *
 * @remarks
 * Deliberately not a `DomainException`: no spec or config can cause it, only a template and the
 * writer drifting apart, so it is a fault in stainlex (exit `3`), never silently an empty line.
 */
export class UnfilledTemplateSlotException extends Error {
  /**
   * @param slotName - the slot the template names.
   */
  constructor(readonly slotName: string) {
    super(`The Go template slot '${slotName}' has no text to fill it`);
    this.name = new.target.name;
  }
}
