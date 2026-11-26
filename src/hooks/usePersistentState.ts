"use client";

import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from "react";

/**
 * useState sincronizado con localStorage, seguro para SSR/hidratación:
 * el valor inicial se usa en el primer render y el valor guardado se carga tras montar.
 * Devuelve también `hydrated` para evitar sobrescribir el storage antes de leerlo.
 */
export function usePersistentState<T>(
  key: string,
  initial: T,
): [T, Dispatch<SetStateAction<T>>, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [hydrated, setHydrated] = useState(false);
  const initialRef = useRef(initial);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (stored !== null) {
        const parsed = JSON.parse(stored) as T;
        // Fusiona objetos para tolerar campos nuevos entre versiones.
        const base = initialRef.current;
        if (base && typeof base === "object" && !Array.isArray(base) && parsed && typeof parsed === "object") {
          setValue({ ...base, ...parsed });
        } else {
          setValue(parsed);
        }
      }
    } catch {
      window.localStorage.removeItem(key);
    }
    setHydrated(true);
  }, [key]);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      /* cuota excedida o modo privado: se ignora sin romper la UI */
    }
  }, [key, value, hydrated]);

  return [value, setValue, hydrated];
}
