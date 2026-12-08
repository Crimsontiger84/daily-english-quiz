"""배포 워크플로(.github/workflows/deploy.yml)가 아직 이 이름으로 검사를 부른다.
워크플로 파일은 이 PC의 GitHub 인증으로 고칠 수 없어서, 새 검사 스크립트로 넘겨 준다.
실제 검사: scripts/check_data.py (docs/data/study.json)
"""
import runpy
from pathlib import Path

runpy.run_path(str(Path(__file__).with_name("check_data.py")), run_name="__main__")
