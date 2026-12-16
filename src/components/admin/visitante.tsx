'use client'

import { createContext, useContext } from 'react'

/** Painel de demonstração aberto sem login: só para ver, nada é salvo */
export const VisitanteContext = createContext(false)

export function useVisitante() {
  return useContext(VisitanteContext)
}
