"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

export default function AOSInitializer() {
  const pathname = usePathname();

  useEffect(() => {
    const root = document.documentElement;
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (prefersReducedMotion || typeof IntersectionObserver === "undefined") {
      root.classList.remove("aos-enabled");
      document.querySelectorAll<HTMLElement>("[data-aos]").forEach((el) => {
        el.classList.add("aos-init", "aos-animate");
      });
      return;
    }

    root.classList.add("aos-enabled");

    const revealIfInOrAboveViewport = (el: HTMLElement): boolean => {
      const rect = el.getBoundingClientRect();
      if (rect.top <= window.innerHeight * 0.96) {
        el.classList.add("aos-animate");
        return true;
      }
      return false;
    };

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("aos-animate");
            observer.unobserve(entry.target);
          }
        }
      },
      {
        rootMargin: "0px 0px -40px 0px",
        threshold: 0.06,
      }
    );

    const registerElement = (el: HTMLElement, reset = false) => {
      if (el.closest("[hidden]")) return;
      el.classList.add("aos-init");
      if (reset) {
        el.classList.remove("aos-animate");
      }
      if (!el.classList.contains("aos-animate")) {
        if (revealIfInOrAboveViewport(el)) {
          observer.unobserve(el);
        } else {
          observer.observe(el);
        }
      }
    };

    document.querySelectorAll<HTMLElement>("[data-aos]").forEach((el) => {
      registerElement(el, true);
    });

    const mutationObserver =
      typeof MutationObserver !== "undefined" && document.body
        ? new MutationObserver((mutations) => {
            for (const mutation of mutations) {
              for (const node of mutation.addedNodes) {
                if (!(node instanceof HTMLElement)) continue;
                if (node.matches("[data-aos]")) {
                  registerElement(node, false);
                }
                node
                  .querySelectorAll<HTMLElement>("[data-aos]")
                  .forEach((child) => registerElement(child, false));
              }
            }
          })
        : null;

    mutationObserver?.observe(document.body, {
      childList: true,
      subtree: true,
    });

    const handleScrollSweep = () => {
      document
        .querySelectorAll<HTMLElement>("[data-aos]:not(.aos-animate)")
        .forEach((el) => {
          if (el.closest("[hidden]")) return;
          if (revealIfInOrAboveViewport(el)) {
            observer.unobserve(el);
          }
        });
    };

    window.addEventListener("scroll", handleScrollSweep, { passive: true });

    return () => {
      observer.disconnect();
      mutationObserver?.disconnect();
      window.removeEventListener("scroll", handleScrollSweep);
    };
  }, [pathname]);

  return null;
}
