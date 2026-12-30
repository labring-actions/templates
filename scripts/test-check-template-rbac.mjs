#!/usr/bin/env node
import test from 'node:test';
import assert from 'node:assert/strict';
import { checkTemplateContent } from './check-template-rbac.mjs';

test('passes clean template with KubeBlocks Cluster (no serviceAccountName, no DB RBAC)', () => {
  const yaml = `
apiVersion: app.sealos.io/v1
kind: Template
metadata:
  name: clean-app
spec:
  title: Clean App
---
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: \${{ defaults.app_name }}-pg
  labels:
    sealos-db-provider-cr: \${{ defaults.app_name }}-pg
spec:
  clusterDefinitionRef: postgresql
  componentSpecs:
    - name: postgresql
      componentDefRef: postgresql
      replicas: 1
`;
  const errors = checkTemplateContent(yaml, 'template/clean-app/index.yaml');
  assert.deepEqual(errors, []);
});

test('passes scoped non-DB Job RBAC alongside KubeBlocks Cluster', () => {
  const yaml = `
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: \${{ defaults.app_name }}-pg
spec:
  componentSpecs:
    - name: postgresql
      replicas: 1
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: \${{ defaults.app_name }}-pg-sync
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: \${{ defaults.app_name }}-pg-sync
rules:
  - apiGroups: [""]
    resources: ["secrets"]
    verbs: ["create"]
  - apiGroups: [""]
    resources: ["secrets"]
    resourceNames: ["\${{ defaults.app_name }}-pg-conn-credential"]
    verbs: ["get", "patch", "update"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: \${{ defaults.app_name }}-pg-sync
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: \${{ defaults.app_name }}-pg-sync
subjects:
  - kind: ServiceAccount
    name: \${{ defaults.app_name }}-pg-sync
`;
  const errors = checkTemplateContent(yaml, 'template/scoped-job/index.yaml');
  assert.deepEqual(errors, []);
});

test('fails KubeBlocks Cluster with serviceAccountName at top level', () => {
  const yaml = `
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: \${{ defaults.app_name }}-pg
spec:
  componentSpecs:
    - name: postgresql
      serviceAccountName: \${{ defaults.app_name }}-pg
      replicas: 1
`;
  const errors = checkTemplateContent(yaml, 'template/bad-cluster/index.yaml');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /serviceAccountName/);
});

test('fails KubeBlocks Cluster with serviceAccountName inside conditional if/else blocks', () => {
  const yaml = `
apiVersion: app.sealos.io/v1
kind: Template
metadata:
  name: cond-cluster
---
\${{ if(inputs.enable_pg === 'true') }}
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: \${{ defaults.app_name }}-pg
spec:
  componentSpecs:
    - name: postgresql
      serviceAccountName: \${{ defaults.app_name }}-pg
      replicas: 1
\${{ else() }}
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: \${{ defaults.app_name }}-mysql
spec:
  componentSpecs:
    - name: mysql
      serviceAccountName: \${{ defaults.app_name }}-mysql
      replicas: 1
\${{ endif() }}
`;
  const errors = checkTemplateContent(yaml, 'template/cond-cluster/index.yaml');
  assert.equal(errors.length, 2);
  assert.ok(errors.some((e) => e.includes('-pg')));
  assert.ok(errors.some((e) => e.includes('-mysql')));
});

test('fails DB ServiceAccount, Role, and RoleBinding detected via sealos-db-provider-cr label', () => {
  const yaml = `
apiVersion: v1
kind: ServiceAccount
metadata:
  name: \${{ defaults.app_name }}-helper
  labels:
    sealos-db-provider-cr: \${{ defaults.app_name }}-pg
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: \${{ defaults.app_name }}-helper
  labels:
    sealos-db-provider-cr: \${{ defaults.app_name }}-pg
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: \${{ defaults.app_name }}-helper
  labels:
    sealos-db-provider-cr: \${{ defaults.app_name }}-pg
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: \${{ defaults.app_name }}-helper
subjects:
  - kind: ServiceAccount
    name: \${{ defaults.app_name }}-helper
`;
  const errors = checkTemplateContent(yaml, 'template/bad-label/index.yaml');
  assert.equal(errors.length, 3);
  assert.ok(errors.every((e) => e.includes('sealos-db-provider-cr')));
});

test('fails DB ServiceAccount, Role, and RoleBinding matching Cluster metadata.name without label', () => {
  const yaml = `
apiVersion: apps.kubeblocks.io/v1alpha1
kind: Cluster
metadata:
  name: \${{ defaults.app_name }}-pg
spec:
  componentSpecs:
    - name: postgresql
      replicas: 1
---
apiVersion: v1
kind: ServiceAccount
metadata:
  name: \${{ defaults.app_name }}-pg
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: \${{ defaults.app_name }}-pg
rules:
  - apiGroups: [""]
    resources: ["pods"]
    verbs: ["get"]
---
apiVersion: rbac.authorization.k8s.io/v1
kind: RoleBinding
metadata:
  name: \${{ defaults.app_name }}-pg
roleRef:
  apiGroup: rbac.authorization.k8s.io
  kind: Role
  name: \${{ defaults.app_name }}-pg
subjects:
  - kind: ServiceAccount
    name: \${{ defaults.app_name }}-pg
`;
  const errors = checkTemplateContent(yaml, 'template/bad-name-match/index.yaml');
  assert.equal(errors.length, 3);
  assert.ok(errors.every((e) => e.includes('shares metadata.name with KubeBlocks Cluster')));
});

test('fails new wildcard */*/* Role and ClusterRole (both DB and non-DB)', () => {
  const yaml = `
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: \${{ defaults.app_name }}-app-role
rules:
  - apiGroups:
      - '*'
    resources:
      - '*'
    verbs:
      - '*'
---
apiVersion: rbac.authorization.k8s.io/v1
kind: ClusterRole
metadata:
  name: \${{ defaults.app_name }}-cluster-admin
rules:
  - apiGroups: ["*"]
    resources: ["*"]
    verbs: ["*"]
`;
  const errors = checkTemplateContent(yaml, 'template/bad-wildcard/index.yaml');
  assert.equal(errors.length, 2);
  assert.ok(errors.every((e) => e.includes('wildcard permissions')));
});

test('passes grandfathered wildcard Role in template/laf/index.yaml but rejects additional wildcard Roles there', () => {
  const allowedYaml = `
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: \${{ defaults.app_name }}-role
rules:
  - apiGroups: ['*']
    resources: ['*']
    verbs: ['*']
`;
  assert.deepEqual(checkTemplateContent(allowedYaml, 'template/laf/index.yaml'), []);

  const extraWildcardYaml = `
${allowedYaml}
---
apiVersion: rbac.authorization.k8s.io/v1
kind: Role
metadata:
  name: \${{ defaults.app_name }}-extra-role
rules:
  - apiGroups: ['*']
    resources: ['*']
    verbs: ['*']
`;
  const errors = checkTemplateContent(extraWildcardYaml, 'template/laf/index.yaml');
  assert.equal(errors.length, 1);
  assert.match(errors[0], /extra-role/);
});
