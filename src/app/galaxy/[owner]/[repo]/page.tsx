"use client";

import { useParams } from "next/navigation";
import GalaxyCanvas from "@/components/GalaxyCanvas";

export default function GalaxyPage() {
  const params = useParams();
  const owner = params.owner as string;
  const repo = params.repo as string;

  return <GalaxyCanvas owner={owner} repo={repo} />;
}
