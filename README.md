# R10N

A private local chat interface for an Ollama model, with an optional document knowledge base and a dataset builder for separate LoRA fine-tuning. Powered by R10N — your own local AI created by Abhi Khatiwada.

## Run the chat app

1. Install Node.js 18 or newer.
2. Start Ollama and make sure your model is available (`ollama list`).
3. From this folder, run:

   ```powershell
   npm start
   ```

4. Open <http://127.0.0.1:3000>.

On Windows, you can instead double-click `run.bat`; it starts the local server and opens the app in your browser. Node.js 18+ and Ollama must already be installed, and Ollama should be running.

The app discovers local models from Ollama and selects the R10N model when present. It listens only on `127.0.0.1`. If Ollama uses a different local address, set `OLLAMA_HOST` before starting the server:

```powershell
$env:OLLAMA_HOST = "http://127.0.0.1:11434"
npm start
```

Chat history is stored in this browser's local storage. Knowledge documents and training examples are stored under `data\` in this project folder. Uploaded knowledge files are limited to plain text, Markdown, JSON, or CSV up to 1 MB each. The knowledge-base toggle retrieves text passages for a chat; it does not train or modify the model.

## Build a fine-tuning dataset

Open **Fine-tuning data**, add instruction/response examples, and export JSONL when ready. The app also saves examples locally to `data\training\dataset.jsonl`, which the provided training script uses. Keep examples relevant, accurate, and free of private information or credentials. Cybersecurity examples should focus on secure development, prevention, detection, incident response, and authorized learning.

## Run a LoRA training job

Ollama's downloaded model is packaged for inference; it is not the original training checkpoint. Fine-tuning requires a compatible Hugging Face model checkpoint (local path or model ID), an installed LLaMA Factory environment, and a supported GPU. A 27B QLoRA run can require substantial VRAM and disk space. Use a Linux environment or WSL2 with a CUDA-compatible NVIDIA setup, and install LLaMA Factory and its dependencies following its instructions for your CUDA/PyTorch versions.

From the same project folder in Linux/WSL (for a Windows checkout, open it under `/mnt/d/...` so it uses the app's saved dataset), run:

```bash
bash training/run_train.sh /path/to/compatible-r10n-checkpoint
```

An optional second argument sets the adapter output directory:

```bash
bash training/run_train.sh /path/to/checkpoint /path/to/output
```

The script uses the locally saved dataset and starts supervised QLoRA training with conservative defaults. Check that the selected checkpoint is a compatible architecture and that its license permits your intended use. The resulting adapter is not automatically merged or loaded into Ollama; export/merge it using the training framework and convert it to an Ollama-compatible model separately.

The browser app never launches shell commands or training jobs.