import { ApiReferenceLayout } from '@/components/api-reference/api-reference-layout';
import { CodeBlock } from '@/components/code/code-block';
import { Heading } from '@/components/ui/heading';
import { Paragraph } from '@/components/ui/paragraph';
import { Stack } from '@/components/ui/stack';
import { API_REFERENCE_PATHS, createApiMetadata } from '@/lib/api-metadata';

export const metadata = createApiMetadata(API_REFERENCE_PATHS.oneOf);

const sample = `import { oneOf, isString, isNumber } from 'is-kit';

// Use varargs with oneOf for union guard composition
const isStringOrNumber = oneOf(isString, isNumber);
isStringOrNumber('x'); // true
isStringOrNumber(1); // true
isStringOrNumber(true); // false`;

const unionSample = `import { oneOf } from 'is-kit';

type AstNode =
  | { kind: 'identifier'; text: string }
  | { kind: 'literal'; value: string }
  | { kind: 'call' };

type Identifier = Extract<AstNode, { kind: 'identifier' }>;
type Literal = Extract<AstNode, { kind: 'literal' }>;

const isIdentifier = (node: AstNode): node is Identifier =>
  node.kind === 'identifier';
const isLiteral = (node: AstNode): node is Literal => node.kind === 'literal';

// Refine<AstNode, Identifier | Literal>
const isIdentifierOrLiteral = oneOf(isIdentifier, isLiteral);

declare const node: AstNode;
if (isIdentifierOrLiteral(node)) {
  // node: Identifier | Literal
  // The members stay separate, so narrow further on node.kind if needed.
  if (node.kind === 'identifier') {
    node.text; // string
  }
}`;

const precisionSample = `import { oneOf } from 'is-kit';

type AstNode =
  | { kind: 'identifier'; text: string }
  | { kind: 'literal'; value: string }
  | { kind: 'call' };

// This guard only promises the broad AstNode type.
const isNamedNode = (node: AstNode): node is AstNode =>
  node.kind !== 'call';

const isNamedOrCall = oneOf(isNamedNode, (node: AstNode): node is AstNode =>
  node.kind === 'call'
);

declare const node: AstNode;
if (isNamedOrCall(node)) {
  // node: AstNode
  // oneOf cannot recover Identifier | Literal from a guard that returns AstNode.
}`;

const notSample = `import { isString, not, safeParseWith } from 'is-kit';

const isNotString = not(isString); // Check<unknown, unknown>
const stringOrZero = (v: string | number): v is string | 0 =>
  typeof v === 'string' || v === 0;
const other = not(stringOrZero); // Check<string | number, string | number>
const parseOther = safeParseWith(other);

declare const value: string | number;
if (!other(value)) {
  // Zero can reach this branch. The value remains string | number.
  const unchanged: string | number = value;
}`;

export default function OneOfPage() {
  return (
    <ApiReferenceLayout currentHref={API_REFERENCE_PATHS.oneOf}>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h1'>oneOf</Heading>
          <Paragraph>
            Guard that passes when any provided guard passes.
          </Paragraph>
        </Stack>
        <CodeBlock code={sample} language='ts' />
      </Stack>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h2'>Evaluation behavior</Heading>
          <Paragraph>
            The returned guard evaluates the supplied guards in order and stops
            at the first one that passes. If none passes, it evaluates each
            guard once and returns <code>false</code>. With no guards,{' '}
            <code>oneOf()</code> returns a guard that always returns{' '}
            <code>false</code>.
          </Paragraph>
          <Paragraph>
            If an invoked guard throws, the error propagates and later guards
            are not evaluated.
          </Paragraph>
        </Stack>
      </Stack>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h2'>Discriminated unions</Heading>
          <Paragraph>
            When the guards share a known input type, <code>oneOf</code>{' '}
            preserves the union of their guarded output types. It does not
            collapse the members to a common supertype, so each member stays
            available for further narrowing inside the guarded branch.
          </Paragraph>
        </Stack>
        <CodeBlock code={unionSample} language='ts' />
      </Stack>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h2'>Precision comes from your guards</Heading>
          <Paragraph>
            <code>oneOf</code> preserves the precision exposed by the guards you
            pass in. If an individual guard already returns a broader type, it
            cannot reconstruct the narrower members from it. Give each guard the
            most specific type predicate you want to keep.
          </Paragraph>
        </Stack>
        <CodeBlock code={precisionSample} language='ts' />
      </Stack>
      <Stack variant='section' gap='md'>
        <Stack gap='xs'>
          <Heading variant='h2'>Negating a validator in v2</Heading>
          <Paragraph>
            <code>not</code> returns a Check over the original input domain,
            even for a Guard. TypeScript removes whole union members with
            <code> Exclude</code>. For example, removing strings and zero from
            <code> string | number</code> leaves <code>number</code>, which
            still includes zero. A predicate claiming that complement would
            incorrectly narrow the failure branch to strings.
          </Paragraph>
        </Stack>
        <CodeBlock code={notSample} language='ts' />
      </Stack>
    </ApiReferenceLayout>
  );
}
