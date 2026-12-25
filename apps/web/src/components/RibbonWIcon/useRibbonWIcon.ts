import { useId } from "react";
import { ROUTE_PATH } from "./RibbonWIcon.constants";

export function useRibbonWIcon() {
  const gid = useId().replace(/[^a-zA-Z0-9]/g, "");
  const route = ROUTE_PATH;
  return { gid, route };
}
