import { useEffect, useState } from "react";

export type Route =
  | { page: "landing" }
  | { page: "app" }
  | { page: "create" }
  | { page: "circle"; id: number };

function parse(hash: string): Route {
  const path = hash.replace(/^#/, "");
  const circle = path.match(/^\/c\/(\d+)$/);
  if (circle) return { page: "circle", id: Number(circle[1]) };
  if (path === "/new") return { page: "create" };
  if (path === "/app") return { page: "app" };
  return { page: "landing" };
}

export function useHashRoute(): Route {
  const [route, setRoute] = useState(() => parse(window.location.hash));
  useEffect(() => {
    const onChange = () => {
      const next = parse(window.location.hash);
      setRoute(next);
      // In-page anchors on the landing page (#how, #faq) are not routes.
      if (window.location.hash.startsWith("#/") || window.location.hash === "") window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onChange);
    return () => window.removeEventListener("hashchange", onChange);
  }, []);
  return route;
}

export const go = (path: string) => {
  window.location.hash = path;
};
