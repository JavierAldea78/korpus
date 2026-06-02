import assert from "node:assert/strict";
import {
  normalizeOpenAlexWork,
  reconstructOpenAlexAbstract
} from "../src/services/sources/openalex";

export function runOpenAlexTests() {
  const abstract = reconstructOpenAlexAbstract({
    fermentation: [2],
    "Solid-state": [0],
    improves: [3],
    grain: [5],
    spent: [4],
    "brewer's": [1]
  });

  assert.equal(abstract, "Solid-state brewer's fermentation improves spent grain");

  const record = normalizeOpenAlexWork({
    id: "https://openalex.org/W123",
    doi: "https://doi.org/10.1234/example.paper",
    display_name: "Solid-state fermentation of brewer's spent grain",
    publication_year: 2024,
    authorships: [
      { author: { display_name: "Alice Researcher" } },
      { author: { display_name: "Bob Scientist" } }
    ],
    primary_location: {
      landing_page_url: "https://example.org/paper"
    },
    open_access: {
      is_oa: true,
      oa_status: "gold"
    },
    abstract_inverted_index: {
      Useful: [0],
      metadata: [1]
    }
  });

  assert.equal(record?.title, "Solid-state fermentation of brewer's spent grain");
  assert.equal(record?.doi, "10.1234/example.paper");
  assert.equal(record?.identifier, "10.1234/example.paper");
  assert.equal(record?.source_url, "https://example.org/paper");
  assert.equal(record?.rights_status, "open_access_metadata");
  assert.equal(record?.requires_user_authentication, false);
  assert.equal(record?.pdf_url, null);
  assert.equal(record?.simulated, false);
}
