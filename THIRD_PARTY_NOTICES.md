# Third-party component notices

Crawlee core (@crawlee/core 4.0.2) supplies the in-memory URL request queue. It is distributed under Apache-2.0. Preserve its upstream license and dependency notices when distributing installed packages. See the [Crawlee project](https://github.com/apify/crawlee). KnockMail continues to use its own guarded HTTP transport.

The offline disposable-domain snapshot in src/server/verification/data/disposable-domains.json comes from [disposable-email-domains](https://github.com/disposable-email-domains/disposable-email-domains) at revision 5eb01f8b3f0a3b350f0a6100a70e99347e38e656. Its upstream CC0-1.0 public-domain dedication is preserved in src/server/verification/data/LICENSE.txt. Source URL, revision, retrieval time and entry count are recorded with the data. The snapshot is a fallible domain signal and does not establish mailbox validity or trustworthiness.

`src/components/ui/fuzzy-critter-footer.tsx` adapts the Fuzzy Critter Footer supplied by the user, authored by Kedhareswer Naidu (@kedhareswer). The [component page](https://21st.dev/@kedhareswer/components/fuzzy-critter-footer) lists the MIT License. Changes: silent operation, pause control, reduced-motion handling, KnockMail integration and React lifecycle fixes. Demo code and placeholder navigation are not used in KnockMail's wrapper.

## MIT License — Fuzzy Critter Footer

Copyright (c) Kedhareswer Naidu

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

Three.js and other packages retain their own licenses and notices in installed distributions. This notice does not replace those notices or the repository's project license.

## Footer crowd

Adapted from the user-supplied [Cold Email Crowd Hero by Floo Design](https://21st.dev/@floodesign/components/cold-email-crowd-hero). The illustrations in public/crowd are [Open Peeps by Pablo Stanley](https://www.openpeeps.com/), CC0.
