# Contributing to Urban Heat Commons

Thank you for your interest in contributing to Urban Heat Commons! We welcome contributions from developers, climate scientists, urban planners, and community organizers.

## Development Workflow
1. Fork the repository and create your feature branch: `git checkout -b feature/amazing-feature`
2. Authenticate to the corporate registry, then install dependencies locally:
   `npm run install:local` (this uses the user-level registry)
3. Run development server: `npm run dev`
4. Run typecheck and lint: `npm run lint`
5. Commit your changes and open a Pull Request.

Before deployment, use `npm run prepare:deploy` so the committed lockfile uses
public npm resolution and Vercel never needs corporate registry access.
