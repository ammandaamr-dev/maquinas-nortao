# Máquinas Nortão

Catálogo de máquinas usadas.

- **`docs/`**: site público (`index.html`) e administração (`admin.html`), publicados no GitHub Pages.
- **Banco:** Supabase, projeto "amanda-move", tabelas `mn_*` e bucket `mn-fotos`. Só quem está em `mn_admins` altera.
- **Dados internos:** cliente, contato, preço e anotações ficam em `mn_controle`, que só administradores leem. Nunca guardar isso em `mn_maquinas`, que é pública.
- **IA:** função `supabase/functions/mn-identificar`, usa o segredo `ANTHROPIC_API_KEY` já existente no projeto. Modelo opcional em `MN_AI_MODEL`.
- **Marca d'água:** aplicada em `docs/assets/marca.js` antes do envio. A foto original não é publicada.
