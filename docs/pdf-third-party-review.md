# PDF third-party review

Evidence: Actions run 48456955087. All four Roboto files report version 3.016 (2026), copyright 2011 The Roboto Project Authors (https://github.com/googlefonts/roboto-classic), SIL Open Font License 1.1, https://openfontlicense.org. pdfmake 0.3.16 MIT license verified from installed package in run 48419476610. Production audit reports no known vulnerabilities; four development advisories remain. 22 unit and 12 browser tests passed; PDF extraction and PNG logo checks passed.

Official OFL guidance: https://openfontlicense.org/ofl-faq/ and https://openfontlicense.org/open-font-license-official-text/. Preserve original font copyright and complete applicable license, including any reserved font name notices. Do not distribute fonts separately for sale. Original Roboto upstream license retrieval was unsuccessful via connector, so exact upstream notice remains a release gate.

Before deployment: collect actual license/notice files for bundled production dependencies (including original upstream quotation app MIT), pdfmake and its bundled font resources; preserve complete text and copyright, make accessible in distributed build, verify against locked versions. An SPDX inventory alone is insufficient. Check visual PDF layout and real device sharing; no commercial release or main merge without owner approval.
