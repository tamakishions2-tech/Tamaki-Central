# kaggle CLI com a chave injetada pelo proxy (a chave real não fica neste computador)
import os, sys
os.environ.setdefault("KAGGLE_API_TOKEN", "KGAT_0123456789abcdef0123456789abcdef")
from kaggle.api.kaggle_api_extended import KaggleApi
KaggleApi._introspect_token = lambda self, t: "tamakishion"
from kaggle.cli import main
sys.exit(main())
