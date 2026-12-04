/**
 * `--bot-identity`'s form, `Name <email>`, as git writes an author: a name, then an email in angle
 * brackets with no space or bracket inside it.
 */
export const botIdentityPattern = /^\s*([^<>]+?)\s*<([^<>\s]+)>\s*$/u;
