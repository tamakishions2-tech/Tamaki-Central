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
  desligar)   # pede para a voz salvar e desligar (rota /encerrar); o endereço vem do ntfy com o CODIGO do notebook
    kg kernels pull "$K" -p "$T" >/dev/null
    C=$(python3 -c "import json,re,glob;d=json.load(open(glob.glob('$T/*.ipynb')[0]));s=''.join(''.join(c['source']) for c in d['cells']);print(re.search(r'CODIGO\s*=\s*\"([^\"]+)\"',s).group(1))"); rm -rf "$T"
    U=$(curl -s --max-time 20 "https://ntfy.sh/$C/json?poll=1&since=12h" | python3 -c "
import sys,json
u=''
for l in sys.stdin:
  try: m=json.loads(l); x=json.loads(m['message'])
  except: continue
  if x.get('estado')=='ligado': u=x.get('url','')
  if x.get('estado')=='encerrado' and x.get('url')==u: u=''
print(u)")
    [ -n "$U" ] && curl -s --max-time 20 -X POST -H "x-codigo: $C" "$U/encerrar" && echo " (pedido para encerrar: $U)" || echo "nenhuma voz ligada achada" ;;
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
