# Quantum Menu Match AI

**AI-assisted restaurant menu to POS catalog matching — with deterministic validation and human review.**

A full-stack application that helps operators reconcile restaurant menu items with point-of-sale catalog codes. The workflow combines spreadsheet parsing, register-specific rules, candidate scoring, LLM assistance and a review interface before exporting the results.

## My contribution

I led the project as part of a team and contributed hands-on to the application and its integrations. My work connects operational requirements to a practical workflow: importing data, matching catalog entries, handling exceptions, reviewing results and supporting production issues.

## The problem

Restaurant menus and POS catalogs use different names, codes, formats and modifier structures. Text similarity alone can produce a plausible but incorrect match, especially for sizes, packages, preparation methods or similarly named products. Operators need to understand and review uncertain decisions.

## What the application does

- Imports spreadsheet data and guides the operator through column mapping and register configuration.
- Converts vendor-specific records into usable matching inputs.
- Combines deterministic candidate scoring with LLM-assisted matching.
- Checks hard conflicts such as numeric variants, diet/zero variants, explicit sizes and package state.
- Applies register-specific policies, including price and confidence constraints where supported.
- Shows live progress and routes uncertain results to human review.
- Exports matched results and missing-item workbooks for operational follow-up.
- Includes separate integration flows for support-ticket delivery and structured menu imports.

The LLM is one component in the workflow. Returned identifiers are validated against the supplied candidates, and confidence/review policies differ between register workflows.

## Architecture

```mermaid
flowchart LR
    A[Spreadsheet files] --> B[React import and mapping wizard]
    B --> C[Register-specific parsing and matching rules]
    C --> D[Candidate scoring and validation]
    D --> E[Node.js AI proxy]
    E --> F[LLM provider]
    F --> G[Validated model response]
    G --> H[Human review]
    D --> H
    H --> I[Workbook exports and follow-up]
```

## Engineering decisions

**Server-side credentials.** Provider API keys are read from server environment variables. They are not bundled into the browser application.

**Validation around AI.** Candidate restrictions and business rules constrain model output instead of treating a language-model suggestion as an authoritative database mapping.

**Register-specific behavior.** Adapters and policy modules account for differences in catalog structure and operational requirements.

**Recoverable workflow.** The interface supports draft state, review, progress reporting and controlled error handling.

**Tests across layers.** The implementation includes Vitest tests for matching decisions, adapters, data conversion, frontend workflows and backend routes. Benchmarks use local datasets separately from source code.

## Stack

React · Vite · JavaScript · Node.js · Tailwind CSS · Gemini API · Anthropic API · XLSX · Vitest · React Testing Library

## About this repository

This is a public project overview for my professional portfolio. The implementation repository remains private. Customer workbooks, internal reports, credentials and operational configuration are not included here. No live service is deployed by this repository.

## Author

Roy Shemer — AI & Automation Lead / Applied AI and Integration Engineering

[GitHub](https://github.com/ROYISHEMER) · [LinkedIn](https://www.linkedin.com/in/%D7%A8%D7%95%D7%A2%D7%99-%D7%A9%D7%9E%D7%A8-3ba308431/)
