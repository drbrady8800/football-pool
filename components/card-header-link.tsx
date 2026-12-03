"use client";
import React from "react";

import { CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowRight } from "lucide-react";
import SeasonLink from "@/components/season-link";

interface CardHeaderWithLinkProps {
  title: string;
  description?: string;
  href: string;
}

export default function CardHeaderWithLink({ title, description, href }: CardHeaderWithLinkProps) {
  return (
    <CardHeader className="p-0">
      <SeasonLink href={href} className="flex items-center justify-between gap-2 p-4 sm:p-6">
        <div className="flex min-w-0 flex-col gap-1.5">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <ArrowRight aria-hidden className="size-6 shrink-0" />
      </SeasonLink>
    </CardHeader>
  );
}
