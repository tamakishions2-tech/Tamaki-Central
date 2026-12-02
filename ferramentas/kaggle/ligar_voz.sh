#!/bin/bash
# Liga o Estúdio de voz no Kaggle (= "Save & Run All" com GPU T4), sem o Tama mexer em nada.
# A chave KGAT_ fica nos "network secrets" do ambiente (host api.kaggle.com, Bearer): o proxy injeta, o código só usa um valor de mentira.
# Uso: bash ferramentas/kaggle/ligar_voz.sh [status|logs|ligar]   (padrão: ligar)
set -e
AQUI=$(cd "$(dirname "$0")" && pwd); K=${KERNEL:-tamakishion/este-tamaki-est-dio-de-voz-br}; T=$(mktemp -d)
python3 -c "import kaggle" 2>/dev/null || pip install -q kaggle >/dev/null 2>&1
kg(){ python3 "$AQUI/kg.py" "$@" 2>&1 | grep -v -E "access_token|KAGGLE_API_TOKEN|Option [AB]|kaggle auth|settings/api|Recommended|No token|If you|First, you|sign up|supply it|Authentication required|account/login|^\s*$" | sed -E 's/tamaki-[A-Za-z0-9_-]{6,}/tamaki-<oculto>/g'; }
case "${1:-ligar}" in
  status) kg kernels status "$K" ;;
  logs) kg kernels logs "$K" | tail -40 ;;
  ligar)
    kg kernels pull "$K" -p "$T" -m >/dev/null
    python3 - "$T/kernel-metadata.json" <<'PY'
import json, sys
p = sys.argv[1]; m = json.load(open(p)); m.pop("id_no", None)
m.update(enable_gpu=True, enable_internet=True, machine_shape="NvidiaTeslaT4")
m.pop("docker_image", None); m["docker_image_pinning_type"] = "latest"  # a imagem fixada era a SEM GPU (de quando o acelerador estava em None)
json.dump(m, open(p, "w"), ensure_ascii=False, indent=2)
PY
    kg kernels push -p "$T" | grep -iE "version|error|erro" ; rm -rf "$T"   # o notebook baixado tem o CODIGO: não fica guardado
    kg kernels status "$K" ;;
esac
