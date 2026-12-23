#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 1 ]]; then
  echo "Usage: bash training/run_train.sh /path/to/huggingface-checkpoint [output-directory]" >&2
  echo "The Ollama model package is not a fine-tuning checkpoint." >&2
  exit 2
fi

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SOURCE_DATASET="$ROOT_DIR/data/training/dataset.jsonl"
TRAINING_DIR="$ROOT_DIR/data/training"
BASE_MODEL="$1"
OUTPUT_DIR="${2:-$ROOT_DIR/data/training/lora-output}"

if [[ ! -s "$SOURCE_DATASET" ]]; then
  echo "No training examples found. Add examples in the Fine-tuning data page and export/save them first." >&2
  exit 1
fi
if ! command -v llamafactory-cli >/dev/null 2>&1; then
  echo "llamafactory-cli is not installed in this environment. See the training setup in README.md." >&2
  exit 1
fi

cp "$ROOT_DIR/training/dataset_info.json" "$TRAINING_DIR/dataset_info.json"
CONFIG_FILE="$ROOT_DIR/data/training/lora_config.yaml"
python - "$BASE_MODEL" "$OUTPUT_DIR" "$CONFIG_FILE" "$TRAINING_DIR" <<'PY'
import json
import sys

base_model, output_dir, config_file, training_dir = sys.argv[1:]
def yaml_string(value):
    return json.dumps(value, ensure_ascii=False)

values = {
    "model_name_or_path": yaml_string(base_model),
    "stage": "sft",7ty
    "do_train": "true",
    "finetuning_type": "lora",
    "lora_target": "all",
    "dataset": "frontend_defensive_security",
    "dataset_dir": yaml_string(training_dir),
    "template": "qwen3",
    "cutoff_len": "2048",
    "overwrite_cache": "true",
    "preprocessing_num_workers": "1",
    "output_dir": yaml_string(output_dir),
    "logging_steps": "5",
    "save_steps": "100",
    "plot_loss": "true",
    "per_device_train_batch_size": "1",
    "gradient_accumulation_steps": "8",
    "learning_rate": "5.0e-5",
    "num_train_epochs": "3.0",
    "lr_scheduler_type": "cosine",
    "warmup_ratio": "0.1",
    "fp16": "true",
    "gradient_checkpointing": "true",
    "quantization_bit": "4",
    "quantization_method": "bitsandbytes",
    "trust_remote_code": "true",
}
with open(config_file, "w", encoding="utf-8") as file:
    file.write("\n".join(f"{key}: {value}" for key, value in values.items()) + "\n")
PY

echo "Starting supervised QLoRA fine-tuning. Training can take hours and uses local GPU resources."
llamafactory-cli train "$CONFIG_FILE"
