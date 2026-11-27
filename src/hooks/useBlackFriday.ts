import { useEffect, useState } from "react";
import {
  carregarCampanhaBlackFriday,
  descontoBlackFridayUnidade,
  type CampanhaBlackFriday,
  type DescontoBlackFriday,
  type ItemBlackFriday,
} from "../lib/blackFriday";

const VAZIA: CampanhaBlackFriday = {
  vigente: false,
  inicio: null,
  fim: null,
  idsElegiveis: new Set(),
};

export function useBlackFriday() {
  const [campanha, setCampanha] = useState<CampanhaBlackFriday>(VAZIA);
  const [pronto, setPronto] = useState(false);

  useEffect(() => {
    let ativo = true;
    void carregarCampanhaBlackFriday()
      .then((dados) => {
        if (ativo) setCampanha(dados);
      })
      .catch((erro: unknown) => {
        console.error("[BLACK FRIDAY]", erro);
      })
      .finally(() => {
        if (ativo) setPronto(true);
      });
    return () => {
      ativo = false;
    };
  }, []);

  const calcular = (itens: ItemBlackFriday[]): DescontoBlackFriday =>
    descontoBlackFridayUnidade(
      itens,
      campanha.idsElegiveis,
      campanha.vigente,
    );

  return {
    pronto,
    vigente: campanha.vigente,
    inicio: campanha.inicio,
    fim: campanha.fim,
    calcular,
  };
}
