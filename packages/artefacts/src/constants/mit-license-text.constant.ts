/**
 * What `LicenseFileService` replaces with `organization.name` in the MIT text: the one holder name
 * of the licence's copyright line (OD-50).
 */
export const mitLicenseHolderToken = '{{organization.name}}';

/**
 * The text of the MIT licence, as published at https://spdx.org/licenses/MIT.html, with
 * {@link mitLicenseHolderToken} where its copyright line names the holder.
 *
 * @remarks
 * The terms are reproduced word for word from the copy shipped in `json-schema-to-ts@3.1.1`
 * (`LICENSE`, which declares MIT; reached through `@anthropic-ai/sdk@0.85.0`). Only that copy's
 * copyright line, which names its own author and year, differs: it reads `Copyright (c) <holder>`
 * with no year, so the file is the same on every run (P3). Newlines are LF and the text ends with one.
 */
export const mitLicenseTemplate = `MIT License

Copyright (c) {{organization.name}}

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;
