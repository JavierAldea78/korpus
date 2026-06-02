# Korpus GitHub Handoff

## A. What Was Exported

- Bundle path: `C:\Users\jaldea\korpus.bundle`
- Source repo path: `C:\Users\jaldea\korpus`
- Source branch: `korpus-mvp`
- Latest source commit before this handoff document: `06db66d3752e7da719a48f95aee77e1317fd4d8c`
- Export prepared: `2026-06-02T09:00:24.0087048+02:00`

The bundle is a full Git history export created with:

```powershell
git bundle create C:\Users\jaldea\korpus.bundle --all
git bundle verify C:\Users\jaldea\korpus.bundle
```

## B. Cloud Shell Upload Instruction

1. Open Google Cloud Shell.
2. Use Cloud Shell menu -> Upload.
3. Upload `korpus.bundle`.

## C. Cloud Shell Import Commands

```bash
git clone ~/korpus.bundle korpus
cd korpus
git branch -M main
git log --oneline -5
```

## D. GitHub Push From Cloud Shell

If GitHub CLI is already authenticated:

```bash
gh auth status
gh repo create JavierAldea78/korpus --private --source . --remote origin --push
```

If the repo already exists:

```bash
git remote add origin https://github.com/JavierAldea78/korpus.git
git push -u origin main
```

If `origin` already exists:

```bash
git remote set-url origin https://github.com/JavierAldea78/korpus.git
git push -u origin main
```

## E. Verification After Push

```bash
git remote -v
git status
git log --oneline -3
```

## F. Safety Notes

- Do not upload `.env.local`.
- Do not paste GitHub tokens into commands.
- Prefer Cloud Shell `gh auth login` or already-authenticated `gh`.
- Do not proceed to KORPUS-003 until the remote push and npm build issue are resolved.
