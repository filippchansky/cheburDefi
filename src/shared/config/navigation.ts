export const navigation = [
  { href: "/", title: "Overview" },
  { href: "/positions", title: "Liquidity Pools" },
  { href: "/analytics", title: "Analytics" },
  { href: "/wallets", title: "Wallets" },
  { href: "/settings", title: "Settings" },
] as const;

export function getCurrentPage(pathname: string) {
  return navigation.find(
    ({ href }) =>
      pathname === href || (href !== "/" && pathname.startsWith(`${href}/`)),
  );
}
