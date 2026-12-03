"use client";
import React from "react";
import { useRouter } from "next/navigation";

import { CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { ArrowRight } from "lucide-react";
import { useYearHref } from "@/lib/contexts/year-context";

interface CardHeaderWithLinkProps {
  title: string;
  description?: string;
  href: string;
}

export default function CardHeaderWithLink({ 
  title,
  description,
  href,
}: CardHeaderWithLinkProps) {
  const router = useRouter();
  const yearHref = useYearHref();

  return (
    <CardHeader
      className="cursor-pointer group"
      onClick={() => router.push(yearHref(href))}
    >
      <div className="flex items-center">
        <div className="flex flex-col gap-1.5">
          <CardTitle>{title}</CardTitle>
          {description && <CardDescription>{description}</CardDescription>}
        </div>
        <ArrowRight 
          className={'w-6 h-6 transition-all duration-300 opacity-0 group-hover:opacity-100 group-hover:translate-x-4'} 
        />
      </div>
    </CardHeader>
  );
}