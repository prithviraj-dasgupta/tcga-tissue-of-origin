"""Build the Hugging Face Space folder and (optionally) upload it.

    python scripts/deploy_space.py            # build space_build/ only
    HF_TOKEN=... python scripts/deploy_space.py --upload

The Space gets: space/README.md (Space settings), space/app.py, space/requirements.txt and a
copy of the tissueorigin package (model and examples included). It is created on first upload,
under the Hugging Face account that owns the token, as <account>/tissue-of-origin.
"""

from __future__ import annotations

import argparse
import os
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "space_build"
SPACE_NAME = "tissue-of-origin"


def build() -> Path:
    if BUILD.exists():
        shutil.rmtree(BUILD)
    shutil.copytree(ROOT / "space", BUILD)
    shutil.copytree(
        ROOT / "src" / "tissueorigin",
        BUILD / "tissueorigin",
        ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
    )
    shutil.copy(ROOT / "LICENSE", BUILD / "LICENSE")
    return BUILD


def upload(folder: Path) -> str:
    from huggingface_hub import HfApi

    token = os.environ["HF_TOKEN"]
    api = HfApi(token=token)
    repo_id = f"{api.whoami()['name']}/{SPACE_NAME}"
    api.create_repo(repo_id, repo_type="space", space_sdk="gradio", exist_ok=True)
    api.upload_folder(
        folder_path=folder,
        repo_id=repo_id,
        repo_type="space",
        commit_message=f"Deploy {os.environ.get('GITHUB_SHA', 'local build')[:7]}",
        delete_patterns="*",  # remove files that are no longer in the build
    )
    return f"https://huggingface.co/spaces/{repo_id}"


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--upload", action="store_true")
    args = parser.parse_args()
    folder = build()
    print(f"Built {folder}")
    if args.upload:
        print(f"Deployed: {upload(folder)}")


if __name__ == "__main__":
    main()
