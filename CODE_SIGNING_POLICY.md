# Code signing policy

This project signs and distributes Windows release artifacts.

## Windows — SignPath Foundation (planned)

We are applying to the SignPath Foundation program (free code signing for open source).

Required statement once approved: "Free code signing provided by SignPath.io, certificate by SignPath Foundation"

Status: Application pending.

### What will be signed

- Windows NSIS installer (`minitok Setup <version>.exe`) published on GitHub Releases.

### Build and signing process

- Artifacts are built from this repository by the public GitHub Actions workflow (`.github/workflows/release.yml`).
- Only CI-built artifacts are submitted to SignPath for signing.
- The private key is held by SignPath (HSM-backed). This project does not store the private key.
- Local self-signed builds (for development only) use `build/minitok-codesign.pfx`, which is gitignored and never distributed.

### Team roles (single-maintainer project)

- Authors (commit access): <https://github.com/Flotic-LC>
- Reviewers: <https://github.com/Flotic-LC> — all external pull requests are reviewed by the maintainer before merge.
- Approvers (each signing request): <https://github.com/Flotic-LC> — each signing request requires explicit approval by the maintainer.

## macOS

- Not currently signed (dmg target is unsigned).

## Linux

- AppImage target is not cryptographically signed.
- Users should obtain artifacts only from the official GitHub Releases page.

## Distribution locations

- <https://github.com/Flotic-LC/minitok-desktop/releases>

## Privacy policy

This program will not transfer any information to other networked systems unless specifically requested by the user.
