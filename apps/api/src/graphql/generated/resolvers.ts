import type { GraphQLResolveInfo, GraphQLScalarType, GraphQLScalarTypeConfig } from 'graphql';
import type { TagView } from '../tags.js';
import type { SnippetView } from '../library-reads.js';
import type { SnippetPage, TagPage } from '../library-page.js';
export type Maybe<T> = T | null;
export type InputMaybe<T> = Maybe<T>;
export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };
export type MakeOptional<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]?: Maybe<T[SubKey]> };
export type MakeMaybe<T, K extends keyof T> = Omit<T, K> & { [SubKey in K]: Maybe<T[SubKey]> };
export type MakeEmpty<T extends { [key: string]: unknown }, K extends keyof T> = { [_ in K]?: never };
export type Incremental<T> = T | { [P in keyof T]?: P extends ' $fragmentName' | '__typename' ? T[P] : never };
export type Omit<T, K extends keyof T> = Pick<T, Exclude<keyof T, K>>;
export type RequireFields<T, K extends keyof T> = Omit<T, K> & { [P in K]-?: NonNullable<T[P]> };
/** All built-in and custom scalars, mapped to their actual values */
export type Scalars = {
  ID: { input: string; output: string; }
  String: { input: string; output: string; }
  Boolean: { input: boolean; output: boolean; }
  Int: { input: number; output: number; }
  Float: { input: number; output: number; }
  DateTime: { input: Date; output: Date; }
};

export type CreateSnippetInput = {
  code: Scalars['String']['input'];
  description?: InputMaybe<Scalars['String']['input']>;
  filename?: InputMaybe<Scalars['String']['input']>;
  language: SnippetLanguage;
  tags?: Array<Scalars['String']['input']>;
  title: Scalars['String']['input'];
};

export type CreateSnippetResult = Snippet | ValidationError;

export type LinkDependencyResult = Snippet | ValidationError;

export type Mutation = {
  __typename?: 'Mutation';
  createSnippet: CreateSnippetResult;
  deleteSnippet: Scalars['Boolean']['output'];
  deleteTag: Scalars['Boolean']['output'];
  linkDependency: LinkDependencyResult;
  renameTag: RenameTagResult;
  setSnippetTags: SetSnippetTagsResult;
  unlinkDependency: UnlinkDependencyResult;
  updateSnippet: UpdateSnippetResult;
};


export type MutationCreateSnippetArgs = {
  input: CreateSnippetInput;
};


export type MutationDeleteSnippetArgs = {
  id: Scalars['ID']['input'];
};


export type MutationDeleteTagArgs = {
  id: Scalars['ID']['input'];
};


export type MutationLinkDependencyArgs = {
  dependsOnId: Scalars['ID']['input'];
  snippetId: Scalars['ID']['input'];
};


export type MutationRenameTagArgs = {
  id: Scalars['ID']['input'];
  name: Scalars['String']['input'];
};


export type MutationSetSnippetTagsArgs = {
  snippetId: Scalars['ID']['input'];
  tags: Array<Scalars['String']['input']>;
};


export type MutationUnlinkDependencyArgs = {
  dependsOnId: Scalars['ID']['input'];
  snippetId: Scalars['ID']['input'];
};


export type MutationUpdateSnippetArgs = {
  id: Scalars['ID']['input'];
  input: UpdateSnippetInput;
};

export type Node = {
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type PageInfo = {
  __typename?: 'PageInfo';
  endCursor?: Maybe<Scalars['String']['output']>;
  hasNextPage: Scalars['Boolean']['output'];
  hasPreviousPage: Scalars['Boolean']['output'];
  startCursor?: Maybe<Scalars['String']['output']>;
};

export type Query = {
  __typename?: 'Query';
  node?: Maybe<Node>;
  snippet?: Maybe<Snippet>;
  snippets: SnippetConnection;
  tags: TagConnection;
  viewer?: Maybe<Viewer>;
};


export type QueryNodeArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySnippetArgs = {
  id: Scalars['ID']['input'];
};


export type QuerySnippetsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  filter?: InputMaybe<SnippetFilterInput>;
  first?: Scalars['Int']['input'];
  sort?: SnippetSortInput;
};


export type QueryTagsArgs = {
  after?: InputMaybe<Scalars['String']['input']>;
  first?: Scalars['Int']['input'];
  search?: InputMaybe<Scalars['String']['input']>;
};

export type RenameTagResult = Tag | ValidationError;

export type SetSnippetTagsResult = Snippet | ValidationError;

export type Snippet = Node & {
  __typename?: 'Snippet';
  code: Scalars['String']['output'];
  createdAt: Scalars['DateTime']['output'];
  dependencies: Array<Snippet>;
  dependents: Array<Snippet>;
  description?: Maybe<Scalars['String']['output']>;
  filename?: Maybe<Scalars['String']['output']>;
  id: Scalars['ID']['output'];
  language: SnippetLanguage;
  publishedAt?: Maybe<Scalars['DateTime']['output']>;
  shareId?: Maybe<Scalars['ID']['output']>;
  tags: Array<Tag>;
  title: Scalars['String']['output'];
  updatedAt: Scalars['DateTime']['output'];
  visibility: SnippetVisibility;
};

export type SnippetConnection = {
  __typename?: 'SnippetConnection';
  edges: Array<SnippetEdge>;
  pageInfo: PageInfo;
  totalCount: Scalars['Int']['output'];
};

export type SnippetEdge = {
  __typename?: 'SnippetEdge';
  cursor: Scalars['String']['output'];
  node: Snippet;
};

export type SnippetFilterInput = {
  language?: InputMaybe<SnippetLanguage>;
  search?: InputMaybe<Scalars['String']['input']>;
  tagName?: InputMaybe<Scalars['String']['input']>;
  visibility?: InputMaybe<SnippetVisibility>;
};

export type SnippetLanguage =
  | 'BASH'
  | 'C'
  | 'CPP'
  | 'CSHARP'
  | 'CSS'
  | 'GO'
  | 'HTML'
  | 'JAVA'
  | 'JAVASCRIPT'
  | 'JSON'
  | 'MARKDOWN'
  | 'PLAINTEXT'
  | 'PYTHON'
  | 'RUST'
  | 'SQL'
  | 'SWIFT'
  | 'TYPESCRIPT'
  | 'YAML';

export type SnippetSortInput = {
  direction?: SortDirection;
  field?: SortField;
};

export type SnippetVisibility =
  | 'PRIVATE'
  | 'PUBLIC';

export type SortDirection =
  | 'ASC'
  | 'DESC';

export type SortField =
  | 'CREATED_AT'
  | 'TITLE'
  | 'UPDATED_AT';

export type Tag = Node & {
  __typename?: 'Tag';
  createdAt: Scalars['DateTime']['output'];
  id: Scalars['ID']['output'];
  name: Scalars['String']['output'];
  snippetCount: Scalars['Int']['output'];
  updatedAt: Scalars['DateTime']['output'];
};

export type TagConnection = {
  __typename?: 'TagConnection';
  edges: Array<TagEdge>;
  pageInfo: PageInfo;
  totalCount: Scalars['Int']['output'];
};

export type TagEdge = {
  __typename?: 'TagEdge';
  cursor: Scalars['String']['output'];
  node: Tag;
};

export type UnlinkDependencyResult = Snippet | ValidationError;

export type UpdateSnippetInput = {
  code?: InputMaybe<Scalars['String']['input']>;
  description?: InputMaybe<Scalars['String']['input']>;
  expectedUpdatedAt?: InputMaybe<Scalars['DateTime']['input']>;
  filename?: InputMaybe<Scalars['String']['input']>;
  language?: InputMaybe<SnippetLanguage>;
  title?: InputMaybe<Scalars['String']['input']>;
};

export type UpdateSnippetResult = Snippet | ValidationError;

export type ValidationError = {
  __typename?: 'ValidationError';
  code: ValidationErrorCode;
  field?: Maybe<Scalars['String']['output']>;
  message: Scalars['String']['output'];
};

export type ValidationErrorCode =
  | 'CIRCULAR_DEPENDENCY'
  | 'CONFLICT'
  | 'INVALID_INPUT'
  | 'LIMIT_EXCEEDED'
  | 'NOT_FOUND'
  | 'SELF_DEPENDENCY';

export type Viewer = {
  __typename?: 'Viewer';
  email: Scalars['String']['output'];
  emailVerified: Scalars['Boolean']['output'];
  id: Scalars['ID']['output'];
  image?: Maybe<Scalars['String']['output']>;
  name: Scalars['String']['output'];
};



export type ResolverTypeWrapper<T> = Promise<T> | T;


export type ResolverWithResolve<TResult, TParent, TContext, TArgs> = {
  resolve: ResolverFn<TResult, TParent, TContext, TArgs>;
};
export type Resolver<TResult, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = ResolverFn<TResult, TParent, TContext, TArgs> | ResolverWithResolve<TResult, TParent, TContext, TArgs>;

export type ResolverFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => Promise<TResult> | TResult;

export type SubscriptionSubscribeFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => AsyncIterable<TResult> | Promise<AsyncIterable<TResult>>;

export type SubscriptionResolveFn<TResult, TParent, TContext, TArgs> = (
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;

export interface SubscriptionSubscriberObject<TResult, TKey extends string, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<{ [key in TKey]: TResult }, TParent, TContext, TArgs>;
  resolve?: SubscriptionResolveFn<TResult, { [key in TKey]: TResult }, TContext, TArgs>;
}

export interface SubscriptionResolverObject<TResult, TParent, TContext, TArgs> {
  subscribe: SubscriptionSubscribeFn<any, TParent, TContext, TArgs>;
  resolve: SubscriptionResolveFn<TResult, any, TContext, TArgs>;
}

export type SubscriptionObject<TResult, TKey extends string, TParent, TContext, TArgs> =
  | SubscriptionSubscriberObject<TResult, TKey, TParent, TContext, TArgs>
  | SubscriptionResolverObject<TResult, TParent, TContext, TArgs>;

export type SubscriptionResolver<TResult, TKey extends string, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> =
  | ((...args: any[]) => SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>)
  | SubscriptionObject<TResult, TKey, TParent, TContext, TArgs>;

export type TypeResolveFn<TTypes, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (
  parent: TParent,
  context: TContext,
  info: GraphQLResolveInfo
) => Maybe<TTypes> | Promise<Maybe<TTypes>>;

export type IsTypeOfResolverFn<T = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>> = (obj: T, context: TContext, info: GraphQLResolveInfo) => boolean | Promise<boolean>;

export type NextResolverFn<T> = () => Promise<T>;

export type DirectiveResolverFn<TResult = Record<PropertyKey, never>, TParent = Record<PropertyKey, never>, TContext = Record<PropertyKey, never>, TArgs = Record<PropertyKey, never>> = (
  next: NextResolverFn<TResult>,
  parent: TParent,
  args: TArgs,
  context: TContext,
  info: GraphQLResolveInfo
) => TResult | Promise<TResult>;



/** Mapping of union types */
export type ResolversUnionTypes<_RefType extends Record<string, unknown>> = {
  CreateSnippetResult:
    | ( SnippetView )
    | ( ValidationError )
  ;
  LinkDependencyResult:
    | ( SnippetView )
    | ( ValidationError )
  ;
  RenameTagResult:
    | ( TagView )
    | ( ValidationError )
  ;
  SetSnippetTagsResult:
    | ( SnippetView )
    | ( ValidationError )
  ;
  UnlinkDependencyResult:
    | ( SnippetView )
    | ( ValidationError )
  ;
  UpdateSnippetResult:
    | ( SnippetView )
    | ( ValidationError )
  ;
};

/** Mapping of interface types */
export type ResolversInterfaceTypes<_RefType extends Record<string, unknown>> = {
  Node:
    | ( SnippetView )
    | ( TagView )
  ;
};

/** Mapping between all available schema types and the resolvers types */
export type ResolversTypes = {
  Boolean: ResolverTypeWrapper<Scalars['Boolean']['output']>;
  CreateSnippetInput: CreateSnippetInput;
  CreateSnippetResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['CreateSnippetResult']>;
  DateTime: ResolverTypeWrapper<Scalars['DateTime']['output']>;
  ID: ResolverTypeWrapper<Scalars['ID']['output']>;
  Int: ResolverTypeWrapper<Scalars['Int']['output']>;
  LinkDependencyResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['LinkDependencyResult']>;
  Mutation: ResolverTypeWrapper<Record<PropertyKey, never>>;
  Node: ResolverTypeWrapper<ResolversInterfaceTypes<ResolversTypes>['Node']>;
  PageInfo: ResolverTypeWrapper<PageInfo>;
  Query: ResolverTypeWrapper<Record<PropertyKey, never>>;
  RenameTagResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['RenameTagResult']>;
  SetSnippetTagsResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['SetSnippetTagsResult']>;
  Snippet: ResolverTypeWrapper<SnippetView>;
  SnippetConnection: ResolverTypeWrapper<SnippetPage>;
  SnippetEdge: ResolverTypeWrapper<Omit<SnippetEdge, 'node'> & { node: ResolversTypes['Snippet'] }>;
  SnippetFilterInput: SnippetFilterInput;
  SnippetLanguage: SnippetLanguage;
  SnippetSortInput: SnippetSortInput;
  SnippetVisibility: SnippetVisibility;
  SortDirection: SortDirection;
  SortField: SortField;
  String: ResolverTypeWrapper<Scalars['String']['output']>;
  Tag: ResolverTypeWrapper<TagView>;
  TagConnection: ResolverTypeWrapper<TagPage>;
  TagEdge: ResolverTypeWrapper<Omit<TagEdge, 'node'> & { node: ResolversTypes['Tag'] }>;
  UnlinkDependencyResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['UnlinkDependencyResult']>;
  UpdateSnippetInput: UpdateSnippetInput;
  UpdateSnippetResult: ResolverTypeWrapper<ResolversUnionTypes<ResolversTypes>['UpdateSnippetResult']>;
  ValidationError: ResolverTypeWrapper<ValidationError>;
  ValidationErrorCode: ValidationErrorCode;
  Viewer: ResolverTypeWrapper<Viewer>;
};

/** Mapping between all available schema types and the resolvers parents */
export type ResolversParentTypes = {
  Boolean: Scalars['Boolean']['output'];
  CreateSnippetInput: CreateSnippetInput;
  CreateSnippetResult: ResolversUnionTypes<ResolversParentTypes>['CreateSnippetResult'];
  DateTime: Scalars['DateTime']['output'];
  ID: Scalars['ID']['output'];
  Int: Scalars['Int']['output'];
  LinkDependencyResult: ResolversUnionTypes<ResolversParentTypes>['LinkDependencyResult'];
  Mutation: Record<PropertyKey, never>;
  Node: ResolversInterfaceTypes<ResolversParentTypes>['Node'];
  PageInfo: PageInfo;
  Query: Record<PropertyKey, never>;
  RenameTagResult: ResolversUnionTypes<ResolversParentTypes>['RenameTagResult'];
  SetSnippetTagsResult: ResolversUnionTypes<ResolversParentTypes>['SetSnippetTagsResult'];
  Snippet: SnippetView;
  SnippetConnection: SnippetPage;
  SnippetEdge: Omit<SnippetEdge, 'node'> & { node: ResolversParentTypes['Snippet'] };
  SnippetFilterInput: SnippetFilterInput;
  SnippetSortInput: SnippetSortInput;
  String: Scalars['String']['output'];
  Tag: TagView;
  TagConnection: TagPage;
  TagEdge: Omit<TagEdge, 'node'> & { node: ResolversParentTypes['Tag'] };
  UnlinkDependencyResult: ResolversUnionTypes<ResolversParentTypes>['UnlinkDependencyResult'];
  UpdateSnippetInput: UpdateSnippetInput;
  UpdateSnippetResult: ResolversUnionTypes<ResolversParentTypes>['UpdateSnippetResult'];
  ValidationError: ValidationError;
  Viewer: Viewer;
};

export type CreateSnippetResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['CreateSnippetResult'] = ResolversParentTypes['CreateSnippetResult']> = {
  __resolveType: TypeResolveFn<'Snippet' | 'ValidationError', ParentType, ContextType>;
};

export interface DateTimeScalarConfig extends GraphQLScalarTypeConfig<ResolversTypes['DateTime'], any> {
  name: 'DateTime';
}

export type LinkDependencyResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['LinkDependencyResult'] = ResolversParentTypes['LinkDependencyResult']> = {
  __resolveType: TypeResolveFn<'Snippet' | 'ValidationError', ParentType, ContextType>;
};

export type MutationResolvers<ContextType = any, ParentType extends ResolversParentTypes['Mutation'] = ResolversParentTypes['Mutation']> = {
  createSnippet?: Resolver<ResolversTypes['CreateSnippetResult'], ParentType, ContextType, RequireFields<MutationCreateSnippetArgs, 'input'>>;
  deleteSnippet?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteSnippetArgs, 'id'>>;
  deleteTag?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType, RequireFields<MutationDeleteTagArgs, 'id'>>;
  linkDependency?: Resolver<ResolversTypes['LinkDependencyResult'], ParentType, ContextType, RequireFields<MutationLinkDependencyArgs, 'dependsOnId' | 'snippetId'>>;
  renameTag?: Resolver<ResolversTypes['RenameTagResult'], ParentType, ContextType, RequireFields<MutationRenameTagArgs, 'id' | 'name'>>;
  setSnippetTags?: Resolver<ResolversTypes['SetSnippetTagsResult'], ParentType, ContextType, RequireFields<MutationSetSnippetTagsArgs, 'snippetId' | 'tags'>>;
  unlinkDependency?: Resolver<ResolversTypes['UnlinkDependencyResult'], ParentType, ContextType, RequireFields<MutationUnlinkDependencyArgs, 'dependsOnId' | 'snippetId'>>;
  updateSnippet?: Resolver<ResolversTypes['UpdateSnippetResult'], ParentType, ContextType, RequireFields<MutationUpdateSnippetArgs, 'id' | 'input'>>;
};

export type NodeResolvers<ContextType = any, ParentType extends ResolversParentTypes['Node'] = ResolversParentTypes['Node']> = {
  __resolveType: TypeResolveFn<'Snippet' | 'Tag', ParentType, ContextType>;
};

export type PageInfoResolvers<ContextType = any, ParentType extends ResolversParentTypes['PageInfo'] = ResolversParentTypes['PageInfo']> = {
  endCursor?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  hasNextPage?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  hasPreviousPage?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  startCursor?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
};

export type QueryResolvers<ContextType = any, ParentType extends ResolversParentTypes['Query'] = ResolversParentTypes['Query']> = {
  node?: Resolver<Maybe<ResolversTypes['Node']>, ParentType, ContextType, RequireFields<QueryNodeArgs, 'id'>>;
  snippet?: Resolver<Maybe<ResolversTypes['Snippet']>, ParentType, ContextType, RequireFields<QuerySnippetArgs, 'id'>>;
  snippets?: Resolver<ResolversTypes['SnippetConnection'], ParentType, ContextType, RequireFields<QuerySnippetsArgs, 'first' | 'sort'>>;
  tags?: Resolver<ResolversTypes['TagConnection'], ParentType, ContextType, RequireFields<QueryTagsArgs, 'first'>>;
  viewer?: Resolver<Maybe<ResolversTypes['Viewer']>, ParentType, ContextType>;
};

export type RenameTagResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['RenameTagResult'] = ResolversParentTypes['RenameTagResult']> = {
  __resolveType: TypeResolveFn<'Tag' | 'ValidationError', ParentType, ContextType>;
};

export type SetSnippetTagsResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['SetSnippetTagsResult'] = ResolversParentTypes['SetSnippetTagsResult']> = {
  __resolveType: TypeResolveFn<'Snippet' | 'ValidationError', ParentType, ContextType>;
};

export type SnippetResolvers<ContextType = any, ParentType extends ResolversParentTypes['Snippet'] = ResolversParentTypes['Snippet']> = {
  code?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  dependencies?: Resolver<Array<ResolversTypes['Snippet']>, ParentType, ContextType>;
  dependents?: Resolver<Array<ResolversTypes['Snippet']>, ParentType, ContextType>;
  description?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  filename?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  language?: Resolver<ResolversTypes['SnippetLanguage'], ParentType, ContextType>;
  publishedAt?: Resolver<Maybe<ResolversTypes['DateTime']>, ParentType, ContextType>;
  shareId?: Resolver<Maybe<ResolversTypes['ID']>, ParentType, ContextType>;
  tags?: Resolver<Array<ResolversTypes['Tag']>, ParentType, ContextType>;
  title?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  visibility?: Resolver<ResolversTypes['SnippetVisibility'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type SnippetConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['SnippetConnection'] = ResolversParentTypes['SnippetConnection']> = {
  edges?: Resolver<Array<ResolversTypes['SnippetEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type SnippetEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['SnippetEdge'] = ResolversParentTypes['SnippetEdge']> = {
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['Snippet'], ParentType, ContextType>;
};

export type TagResolvers<ContextType = any, ParentType extends ResolversParentTypes['Tag'] = ResolversParentTypes['Tag']> = {
  createdAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  snippetCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
  updatedAt?: Resolver<ResolversTypes['DateTime'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type TagConnectionResolvers<ContextType = any, ParentType extends ResolversParentTypes['TagConnection'] = ResolversParentTypes['TagConnection']> = {
  edges?: Resolver<Array<ResolversTypes['TagEdge']>, ParentType, ContextType>;
  pageInfo?: Resolver<ResolversTypes['PageInfo'], ParentType, ContextType>;
  totalCount?: Resolver<ResolversTypes['Int'], ParentType, ContextType>;
};

export type TagEdgeResolvers<ContextType = any, ParentType extends ResolversParentTypes['TagEdge'] = ResolversParentTypes['TagEdge']> = {
  cursor?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  node?: Resolver<ResolversTypes['Tag'], ParentType, ContextType>;
};

export type UnlinkDependencyResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['UnlinkDependencyResult'] = ResolversParentTypes['UnlinkDependencyResult']> = {
  __resolveType: TypeResolveFn<'Snippet' | 'ValidationError', ParentType, ContextType>;
};

export type UpdateSnippetResultResolvers<ContextType = any, ParentType extends ResolversParentTypes['UpdateSnippetResult'] = ResolversParentTypes['UpdateSnippetResult']> = {
  __resolveType: TypeResolveFn<'Snippet' | 'ValidationError', ParentType, ContextType>;
};

export type ValidationErrorResolvers<ContextType = any, ParentType extends ResolversParentTypes['ValidationError'] = ResolversParentTypes['ValidationError']> = {
  code?: Resolver<ResolversTypes['ValidationErrorCode'], ParentType, ContextType>;
  field?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  message?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  __isTypeOf?: IsTypeOfResolverFn<ParentType, ContextType>;
};

export type ViewerResolvers<ContextType = any, ParentType extends ResolversParentTypes['Viewer'] = ResolversParentTypes['Viewer']> = {
  email?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
  emailVerified?: Resolver<ResolversTypes['Boolean'], ParentType, ContextType>;
  id?: Resolver<ResolversTypes['ID'], ParentType, ContextType>;
  image?: Resolver<Maybe<ResolversTypes['String']>, ParentType, ContextType>;
  name?: Resolver<ResolversTypes['String'], ParentType, ContextType>;
};

export type Resolvers<ContextType = any> = {
  CreateSnippetResult?: CreateSnippetResultResolvers<ContextType>;
  DateTime?: GraphQLScalarType;
  LinkDependencyResult?: LinkDependencyResultResolvers<ContextType>;
  Mutation?: MutationResolvers<ContextType>;
  Node?: NodeResolvers<ContextType>;
  PageInfo?: PageInfoResolvers<ContextType>;
  Query?: QueryResolvers<ContextType>;
  RenameTagResult?: RenameTagResultResolvers<ContextType>;
  SetSnippetTagsResult?: SetSnippetTagsResultResolvers<ContextType>;
  Snippet?: SnippetResolvers<ContextType>;
  SnippetConnection?: SnippetConnectionResolvers<ContextType>;
  SnippetEdge?: SnippetEdgeResolvers<ContextType>;
  Tag?: TagResolvers<ContextType>;
  TagConnection?: TagConnectionResolvers<ContextType>;
  TagEdge?: TagEdgeResolvers<ContextType>;
  UnlinkDependencyResult?: UnlinkDependencyResultResolvers<ContextType>;
  UpdateSnippetResult?: UpdateSnippetResultResolvers<ContextType>;
  ValidationError?: ValidationErrorResolvers<ContextType>;
  Viewer?: ViewerResolvers<ContextType>;
};

