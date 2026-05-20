const GENERIC_APPROVAL = /^[A-Z][\w ]+ is ready, but it needs approval before I make changes\.$/
const SOP_APPROVAL = /^I found the SOP execution path and it is ready to run, but it needs approval before writing curves to the project\./

export function isApprovalPlaceholder(content: string): boolean {
  const text = content.trim()
  return GENERIC_APPROVAL.test(text) || SOP_APPROVAL.test(text)
}
