import { useSyncExternalStore } from "react";

export type Route =
  | { page: "home" }
  | { page: "sheet"; id: string }
  | { page: "campaign"; id: string }
  | { page: "dm"; id: string }
  | { page: "encounter"; campaign: string; id: string }
  | { page: "create"; campaign?: string }
  | { page: "admin" };

function parse(hash: string): Route {
  const parts = hash.replace(/^#\/?/, "").split("/").filter(Boolean).map(decodeURIComponent);
  if (parts[0] === "new") return { page: "create" };
  if (parts[0] === "admin") return { page: "admin" };
  if (parts[0] === "c" && parts[1]) return { page: "sheet", id: parts[1] };
  if (parts[0] === "campaign" && parts[1] && parts[2] === "new") return { page: "create", campaign: parts[1] };
  if (parts[0] === "campaign" && parts[1] && parts[2] === "encounter" && parts[3]) return { page: "encounter", campaign: parts[1], id: parts[3] };
  if (parts[0] === "campaign" && parts[1]) return parts[2] === "dm" ? { page: "dm", id: parts[1] } : { page: "campaign", id: parts[1] };
  return { page: "home" };
}

const subscribe = (f: () => void) => {
  window.addEventListener("hashchange", f);
  return () => window.removeEventListener("hashchange", f);
};

let lastHash = "";
let lastRoute: Route = { page: "home" };

function current() {
  if (location.hash !== lastHash) {
    lastHash = location.hash;
    lastRoute = parse(lastHash);
  }
  return lastRoute;
}

export const useRoute = () => useSyncExternalStore(subscribe, current);

export const href = {
  home: "#/",
  create: (campaign?: string) => (campaign ? `#/campaign/${encodeURIComponent(campaign)}/new` : "#/new"),
  admin: "#/admin",
  sheet: (id: string) => `#/c/${encodeURIComponent(id)}`,
  campaign: (id: string) => `#/campaign/${encodeURIComponent(id)}`,
  dm: (id: string) => `#/campaign/${encodeURIComponent(id)}/dm`,
  encounter: (campaign: string, id: string) => `#/campaign/${encodeURIComponent(campaign)}/encounter/${encodeURIComponent(id)}`,
};
