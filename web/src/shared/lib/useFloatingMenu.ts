import { useEffect, useRef } from "react";
import {
  autoUpdate,
  flip,
  offset,
  shift,
  size,
  useFloating,
  type Placement,
} from "@floating-ui/react-dom";

const VIEWPORT_PADDING = 8;

interface UseFloatingMenuOptions {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  placement: Placement;
  gap?: number;
  // Ограничивает высоту меню свободным местом на экране и включает прокрутку.
  scrollable?: boolean;
}

// Позиционирует выпадающее меню у кнопки-триггера: переворачивает и сдвигает у краёв
// вьюпорта, ведёт за кнопкой при скролле и ресайзе, закрывает по клику мимо и Escape.
export function useFloatingMenu({
  open,
  onOpenChange,
  placement,
  gap = 6,
  scrollable = false,
}: UseFloatingMenuOptions) {
  const { refs, floatingStyles } = useFloating({
    open,
    placement,
    whileElementsMounted: autoUpdate,
    middleware: [
      offset(gap),
      // flip должен идти до size: высота считается уже для выбранной стороны.
      flip({ padding: VIEWPORT_PADDING }),
      shift({ padding: VIEWPORT_PADDING }),
      ...(scrollable
        ? [
            size({
              padding: VIEWPORT_PADDING,
              apply({ availableHeight, elements }) {
                elements.floating.style.maxHeight = `${availableHeight}px`;
                elements.floating.style.overflowY = "auto";
              },
            }),
          ]
        : []),
    ],
  });

  // Колбэк храним в ref, чтобы подписки на события не пересоздавались каждый рендер.
  const onOpenChangeRef = useRef(onOpenChange);
  useEffect(() => {
    onOpenChangeRef.current = onOpenChange;
  }, [onOpenChange]);

  useEffect(() => {
    if (!open) return;

    function isInside(target: EventTarget | null) {
      if (!(target instanceof Node)) return false;
      const reference = refs.reference.current;
      const floating = refs.floating.current;
      return (
        (reference instanceof Element && reference.contains(target)) ||
        Boolean(floating?.contains(target))
      );
    }

    function onPointerDown(e: PointerEvent) {
      if (!isInside(e.target)) onOpenChangeRef.current(false);
    }

    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onOpenChangeRef.current(false);
    }

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, refs]);

  return { refs, floatingStyles };
}
