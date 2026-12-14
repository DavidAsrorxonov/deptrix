/* eslint-disable */
import * as types from './graphql';
import type { TypedDocumentNode as DocumentNode } from '@graphql-typed-document-node/core';

/**
 * Map of all GraphQL operations in the project.
 *
 * This map has several performance disadvantages:
 * 1. It is not tree-shakeable, so it will include all operations in the project.
 * 2. It is not minifiable, so the string of a GraphQL query will be multiple times inside the bundle.
 * 3. It does not support dead code elimination, so it will add unused operations.
 *
 * Therefore it is highly recommended to use the babel or swc plugin for production.
 * Learn more about it here: https://the-guild.dev/graphql/codegen/plugins/presets/preset-client#reducing-bundle-size
 */
type Documents = {
    "mutation CreateLibrarySnippet($input: CreateSnippetInput!) {\n  createSnippet(input: $input) {\n    __typename\n    ... on Snippet {\n      id\n    }\n    ... on ValidationError {\n      field\n      message\n    }\n  }\n}": typeof types.CreateLibrarySnippetDocument,
    "mutation UpdateLibrarySnippet($id: ID!, $input: UpdateSnippetInput!) {\n  updateSnippet(id: $id, input: $input) {\n    ... on Snippet {\n      ...LibraryRow\n      description\n      filename\n      code\n      createdAt\n    }\n    ... on ValidationError {\n      errorCode: code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibrarySnippet($id: ID!) {\n  deleteSnippet(id: $id)\n}": typeof types.UpdateLibrarySnippetDocument,
    "fragment LibraryRow on Snippet {\n  id\n  title\n  language\n  visibility\n  updatedAt\n  tags {\n    id\n    name\n  }\n}\n\nfragment LibraryPageInfo on PageInfo {\n  startCursor\n  endCursor\n  hasPreviousPage\n  hasNextPage\n}\n\nquery LibrarySnippets($filter: SnippetFilterInput, $sort: SnippetSortInput, $first: Int!, $after: String) {\n  snippets(filter: $filter, sort: $sort, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        ...LibraryRow\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibraryTags($search: String, $first: Int!, $after: String) {\n  tags(search: $search, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        id\n        name\n        snippetCount\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibrarySnippet($id: ID!) {\n  snippet(id: $id) {\n    ...LibraryRow\n    description\n    filename\n    code\n    createdAt\n  }\n}": typeof types.LibraryRowFragmentDoc,
    "mutation SetLibrarySnippetTags($snippetId: ID!, $tags: [String!]!) {\n  setSnippetTags(snippetId: $snippetId, tags: $tags) {\n    __typename\n    ... on Snippet {\n      id\n      updatedAt\n      tags {\n        id\n        name\n        snippetCount\n      }\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation RenameLibraryTag($id: ID!, $name: String!) {\n  renameTag(id: $id, name: $name) {\n    __typename\n    ... on Tag {\n      id\n      name\n      snippetCount\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibraryTag($id: ID!) {\n  deleteTag(id: $id)\n}": typeof types.SetLibrarySnippetTagsDocument,
};
const documents: Documents = {
    "mutation CreateLibrarySnippet($input: CreateSnippetInput!) {\n  createSnippet(input: $input) {\n    __typename\n    ... on Snippet {\n      id\n    }\n    ... on ValidationError {\n      field\n      message\n    }\n  }\n}": types.CreateLibrarySnippetDocument,
    "mutation UpdateLibrarySnippet($id: ID!, $input: UpdateSnippetInput!) {\n  updateSnippet(id: $id, input: $input) {\n    ... on Snippet {\n      ...LibraryRow\n      description\n      filename\n      code\n      createdAt\n    }\n    ... on ValidationError {\n      errorCode: code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibrarySnippet($id: ID!) {\n  deleteSnippet(id: $id)\n}": types.UpdateLibrarySnippetDocument,
    "fragment LibraryRow on Snippet {\n  id\n  title\n  language\n  visibility\n  updatedAt\n  tags {\n    id\n    name\n  }\n}\n\nfragment LibraryPageInfo on PageInfo {\n  startCursor\n  endCursor\n  hasPreviousPage\n  hasNextPage\n}\n\nquery LibrarySnippets($filter: SnippetFilterInput, $sort: SnippetSortInput, $first: Int!, $after: String) {\n  snippets(filter: $filter, sort: $sort, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        ...LibraryRow\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibraryTags($search: String, $first: Int!, $after: String) {\n  tags(search: $search, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        id\n        name\n        snippetCount\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibrarySnippet($id: ID!) {\n  snippet(id: $id) {\n    ...LibraryRow\n    description\n    filename\n    code\n    createdAt\n  }\n}": types.LibraryRowFragmentDoc,
    "mutation SetLibrarySnippetTags($snippetId: ID!, $tags: [String!]!) {\n  setSnippetTags(snippetId: $snippetId, tags: $tags) {\n    __typename\n    ... on Snippet {\n      id\n      updatedAt\n      tags {\n        id\n        name\n        snippetCount\n      }\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation RenameLibraryTag($id: ID!, $name: String!) {\n  renameTag(id: $id, name: $name) {\n    __typename\n    ... on Tag {\n      id\n      name\n      snippetCount\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibraryTag($id: ID!) {\n  deleteTag(id: $id)\n}": types.SetLibrarySnippetTagsDocument,
};

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 *
 *
 * @example
 * ```ts
 * const query = graphql(`query GetUser($id: ID!) { user(id: $id) { name } }`);
 * ```
 *
 * The query argument is unknown!
 * Please regenerate the types.
 */
export function graphql(source: string): unknown;

/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation CreateLibrarySnippet($input: CreateSnippetInput!) {\n  createSnippet(input: $input) {\n    __typename\n    ... on Snippet {\n      id\n    }\n    ... on ValidationError {\n      field\n      message\n    }\n  }\n}"): (typeof documents)["mutation CreateLibrarySnippet($input: CreateSnippetInput!) {\n  createSnippet(input: $input) {\n    __typename\n    ... on Snippet {\n      id\n    }\n    ... on ValidationError {\n      field\n      message\n    }\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation UpdateLibrarySnippet($id: ID!, $input: UpdateSnippetInput!) {\n  updateSnippet(id: $id, input: $input) {\n    ... on Snippet {\n      ...LibraryRow\n      description\n      filename\n      code\n      createdAt\n    }\n    ... on ValidationError {\n      errorCode: code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibrarySnippet($id: ID!) {\n  deleteSnippet(id: $id)\n}"): (typeof documents)["mutation UpdateLibrarySnippet($id: ID!, $input: UpdateSnippetInput!) {\n  updateSnippet(id: $id, input: $input) {\n    ... on Snippet {\n      ...LibraryRow\n      description\n      filename\n      code\n      createdAt\n    }\n    ... on ValidationError {\n      errorCode: code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibrarySnippet($id: ID!) {\n  deleteSnippet(id: $id)\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "fragment LibraryRow on Snippet {\n  id\n  title\n  language\n  visibility\n  updatedAt\n  tags {\n    id\n    name\n  }\n}\n\nfragment LibraryPageInfo on PageInfo {\n  startCursor\n  endCursor\n  hasPreviousPage\n  hasNextPage\n}\n\nquery LibrarySnippets($filter: SnippetFilterInput, $sort: SnippetSortInput, $first: Int!, $after: String) {\n  snippets(filter: $filter, sort: $sort, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        ...LibraryRow\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibraryTags($search: String, $first: Int!, $after: String) {\n  tags(search: $search, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        id\n        name\n        snippetCount\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibrarySnippet($id: ID!) {\n  snippet(id: $id) {\n    ...LibraryRow\n    description\n    filename\n    code\n    createdAt\n  }\n}"): (typeof documents)["fragment LibraryRow on Snippet {\n  id\n  title\n  language\n  visibility\n  updatedAt\n  tags {\n    id\n    name\n  }\n}\n\nfragment LibraryPageInfo on PageInfo {\n  startCursor\n  endCursor\n  hasPreviousPage\n  hasNextPage\n}\n\nquery LibrarySnippets($filter: SnippetFilterInput, $sort: SnippetSortInput, $first: Int!, $after: String) {\n  snippets(filter: $filter, sort: $sort, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        ...LibraryRow\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibraryTags($search: String, $first: Int!, $after: String) {\n  tags(search: $search, first: $first, after: $after) {\n    edges {\n      cursor\n      node {\n        id\n        name\n        snippetCount\n      }\n    }\n    pageInfo {\n      ...LibraryPageInfo\n    }\n    totalCount\n  }\n}\n\nquery LibrarySnippet($id: ID!) {\n  snippet(id: $id) {\n    ...LibraryRow\n    description\n    filename\n    code\n    createdAt\n  }\n}"];
/**
 * The graphql function is used to parse GraphQL queries into a document that can be used by GraphQL clients.
 */
export function graphql(source: "mutation SetLibrarySnippetTags($snippetId: ID!, $tags: [String!]!) {\n  setSnippetTags(snippetId: $snippetId, tags: $tags) {\n    __typename\n    ... on Snippet {\n      id\n      updatedAt\n      tags {\n        id\n        name\n        snippetCount\n      }\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation RenameLibraryTag($id: ID!, $name: String!) {\n  renameTag(id: $id, name: $name) {\n    __typename\n    ... on Tag {\n      id\n      name\n      snippetCount\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibraryTag($id: ID!) {\n  deleteTag(id: $id)\n}"): (typeof documents)["mutation SetLibrarySnippetTags($snippetId: ID!, $tags: [String!]!) {\n  setSnippetTags(snippetId: $snippetId, tags: $tags) {\n    __typename\n    ... on Snippet {\n      id\n      updatedAt\n      tags {\n        id\n        name\n        snippetCount\n      }\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation RenameLibraryTag($id: ID!, $name: String!) {\n  renameTag(id: $id, name: $name) {\n    __typename\n    ... on Tag {\n      id\n      name\n      snippetCount\n    }\n    ... on ValidationError {\n      code\n      field\n      message\n    }\n  }\n}\n\nmutation DeleteLibraryTag($id: ID!) {\n  deleteTag(id: $id)\n}"];

export function graphql(source: string) {
  return (documents as any)[source] ?? {};
}

export type DocumentType<TDocumentNode extends DocumentNode<any, any>> = TDocumentNode extends DocumentNode<  infer TType,  any>  ? TType  : never;