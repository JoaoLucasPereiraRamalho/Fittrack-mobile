import { Redirect } from "expo-router";
import { useCanAccessApp } from "@/core/session";

export default function Index() {
  return <Redirect href={useCanAccessApp() ? "/inicio" : "/login"} />;
}
