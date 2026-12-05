# Repository Instructions

## 1. Project Overview

The goal of this repository is to develop an application that enriches and maintains ebook metadata.

Many ebooks lack essential metadata, making them difficult to search, categorize, organize, and group correctly within an ebook library. The primary ebook management software used alongside this application is [Calibre](https://calibre-ebook.com/).

The application should simplify the process of completing and improving existing book metadata using external data sources.

### Core Workflow

1. Load the existing metadata of a selected book.
2. Require the user to provide a book URL from one of the supported external sources:
   - [Lubimyczytać](https://lubimyczytac.pl/)
   - [Goodreads](https://www.goodreads.com/)
3. Automatically retrieve and extract available metadata from the provided source.
4. Compare the retrieved metadata with the existing book metadata.
5. Present the differences in a clear and readable format.
6. Allow the user to decide which metadata fields should be added, updated, or preserved.
7. Save the approved changes.

The application should operate primarily on the following files:

- `metadata.opf` — stores the book's metadata in the OPF format.
- `cover.jpg` — stores the current book cover in most cases.

The application must preserve existing metadata unless the user explicitly approves its modification or replacement.

## 2. Technology Stack and Environment

- Python is the primary programming language for backend logic, file operations, data processing, and external data retrieval.
- JavaScript, HTML, and CSS are used to implement the frontend and present information to the user.
- The application should be developed as a web application to support convenient navigation and tab-based workflows.
- `main.py` is the primary application entry point.
- All Python dependencies must be installed and maintained within a dedicated virtual environment (`venv`).
- Every newly introduced Python dependency must be reflected in `requirements.txt`.
- Do not introduce additional dependencies unless they provide a meaningful benefit to the project.
- Do not commit the virtual environment or generated environment files to the repository.

## 3. Repository Structure

Maintain a modular and clearly organized repository structure.

The following structure represents the core repository layout:

```text
/
├── main.py
├── requirements.txt
├── README.md
├── AGENTS.md
├── .gitignore
├── tools/
├── docs/
│   ├── changelog.md
│   └── changelogs/
├── tests/
└── venv/
```

### Directory Responsibilities

- `main.py` — application entry point and application initialization.
- `tools/` — backend modules responsible for handling REST API operations, external integrations, metadata extraction, and related functionality.
- `docs/` — project documentation and change history.
- `docs/changelogs/` — detailed changelog entries for individual development iterations.
- `tests/` — local verification and testing scripts.
- `venv/` — isolated Python virtual environment.

Frontend files should follow the existing repository structure. Avoid unnecessary restructuring unless explicitly required.

The `tests/` and `venv/` directories must remain local and be excluded from version control through `.gitignore`.

## 4. Development Guidelines

### General Principles

- Review the existing repository structure and implementation before introducing changes.
- Reuse existing components, functions, utilities, and styles before creating new ones.
- Follow the established architecture, naming conventions, and coding patterns.
- Keep implementations modular, maintainable, and easy to extend.
- Maintain a clear separation between frontend logic, backend logic, data retrieval, and file operations.
- Implement new functionalities in dedicated modules rather than continuously expanding `main.py`.
- Avoid unnecessary code duplication.
- Avoid unrelated refactoring when implementing a specific change.
- Preserve backward compatibility whenever reasonably possible.
- Do not remove or modify existing functionality unless required by the requested change.

### Metadata Handling

- Preserve the validity and structure of OPF files.
- Do not silently overwrite existing metadata.
- Preserve metadata fields that are unrelated to the requested modification.
- Handle missing, incomplete, and inconsistent metadata gracefully.
- Treat externally retrieved metadata as unverified until reviewed by the user.
- Keep source-specific metadata extraction logic separate from the core metadata processing logic.
- Design external source integrations so that additional metadata providers can be introduced in the future.
- Handle unavailable pages, invalid URLs, network errors, and changes to external website structures gracefully.

## 5. Testing and Verification

Every implementation change must be followed by appropriate testing and verification.

Before considering a task complete:

1. Verify that the application starts successfully.
2. Test the newly introduced or modified functionality.
3. Check that related existing functionality continues to work correctly.
4. Verify that metadata retrieval, processing, comparison, and saving behave as expected, where applicable.
5. Review the application for errors introduced by the change.

### Reference URLs

The following URLs may be used to verify external metadata retrieval and extraction:

**Lubimyczytać:**

https://lubimyczytac.pl/ksiazka/5231530/dwor-rozbitej-harmonii

**Goodreads:**

https://www.goodreads.com/book/show/31050358-a-court-of-splintered-harmony

### Testing Rules

- Store all dedicated testing and verification scripts in the `tests/` directory.
- Create the `tests/` directory if it does not exist.
- Ensure that `tests/` is excluded from version control.
- Use isolated or temporary files when testing operations that modify metadata or cover images.
- Never perform destructive tests on the original ebook library.
- Do not claim that a test passed unless it was actually executed successfully.
- Clearly report failed,