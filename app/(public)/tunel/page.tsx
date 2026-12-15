import type { Metadata } from "next";
import TunelView from "./TunelView";

export const metadata: Metadata = {
  title: "Túnel do Tempo",
  description: "Uma viagem pela história da Contourline, do começo até hoje.",
};

export default function TunelPage() {
  return <TunelView />;
}
