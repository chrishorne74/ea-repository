# ArchiMate 4.0 External Reference Sources

To respect upstream copyright and licensing, third-party ArchiMate 4.0 specification PDFs and ArchiSurance sample XML files are **not** redistributed inside this repository.

## Official & Community References

- **The Open Group — ArchiMate 4.0 Specification**: https://www.opengroup.org/archimate-forum
- **ArchiMate 4.0 Relationships Matrix, ArchiSurance 3.2 XML & Migration Report** (Jan Willem van Veen): https://github.com/jwvveen/archimate-4.0
- **ArchiMate 4.0 RDF Ontology & SHACL Validation Set**: https://github.com/jwvveen/archimate-rdf

## Importing ArchiSurance (ArchiMate 3.2 -> 4.0)

To generate a standalone ArchiMate 4.0 YAML model repository from an ArchiMate 3.2 Exchange XML file:

```bash
curl -sL "https://raw.githubusercontent.com/jwvveen/archimate-4.0/main/archisurance-3.2.xml" -o archisurance-3.2.xml
npm run import:archimate3 -- ./archisurance-3.2.xml ../archisurance-ea-model
npm run validate ../archisurance-ea-model
```
