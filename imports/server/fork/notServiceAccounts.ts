// The profile lists (and the member counts and mention completions built
// from them) leave out accounts made for services, such as the board's
const notServiceAccounts = { serviceAccount: { $ne: true } } as const;

export default notServiceAccounts;
