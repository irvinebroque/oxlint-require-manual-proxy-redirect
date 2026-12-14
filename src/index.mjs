import { propertyName } from './ast.mjs';

export const rule = {
  meta: {
    type: 'problem',
    docs: {
      description:
        "Require redirect: 'manual' on every outbound fetch() call so credentials never follow redirects.",
    },
    schema: [],
  },
  create(context) {
    return {
      CallExpression(node) {
        const { callee } = node;
        if (
          !(callee.type === 'Identifier' && callee.name === 'fetch') &&
          !(
            callee.type === 'MemberExpression' &&
            callee.object.name === 'globalThis' &&
            propertyName(callee) === 'fetch'
          )
        ) {
          return;
        }
        const options = node.arguments[1];
        const redirect =
          options?.type === 'ObjectExpression' &&
          options.properties.findLast(
            (item) =>
              item.type === 'SpreadElement' || item.computed || propertyName(item) === 'redirect',
          );
        if (
          !redirect ||
          redirect.computed ||
          redirect.value?.type !== 'Literal' ||
          redirect.value.value !== 'manual'
        ) {
          context.report({
            node,
            message:
              "Set redirect to 'manual' on every outbound credential proxy fetch so credentials never follow redirects.",
          });
        }
      },
    };
  },
};

export default {
  meta: { name: 'oxlint-require-manual-proxy-redirect' },
  rules: { 'require-manual-proxy-redirect': rule },
};
