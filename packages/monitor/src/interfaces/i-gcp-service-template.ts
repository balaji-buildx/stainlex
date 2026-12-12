/** A secret reference of one container variable in the written `service.yaml` (Knative `secretKeyRef`). */
export interface IGcpServiceSecretKeyRef {
  /** The Secret Manager secret id; the environment name itself. */
  name: string;
  /** The secret version; `latest`. */
  key: string;
}

/** The source of a container variable's value: a Secret Manager secret. */
export interface IGcpServiceValueFrom {
  /** The secret the value comes from. */
  secretKeyRef: IGcpServiceSecretKeyRef;
}

/** One container variable of the written `service.yaml`: a plain value or a secret reference. */
export interface IGcpServiceVariable {
  /** The variable's name. */
  name: string;
  /** A plain value; set on the state and report paths only. */
  value?: string;
  /** A secret reference; set on every environment name. */
  valueFrom?: IGcpServiceValueFrom;
}

/** The container of the written `service.yaml`. */
export interface IGcpServiceContainer {
  /** The image reference. */
  image: string;
  /** The container's variables. */
  env: readonly IGcpServiceVariable[];
}

/** The revision template's metadata. */
export interface IGcpServiceTemplateMetadata {
  /** The revision annotations, which carry the max instance count. */
  annotations: Readonly<Record<string, string>>;
}

/** The revision template of the written `service.yaml`. */
export interface IGcpServiceRevisionTemplate {
  /** The revision annotations. */
  metadata: IGcpServiceTemplateMetadata;
  /** The revision's settings. */
  spec: IGcpServiceRevisionSpec;
}

/** The revision's settings. */
export interface IGcpServiceRevisionSpec {
  /** How many requests one instance serves at once; `1`. */
  containerConcurrency: number;
  /** The identity the service runs as. */
  serviceAccountName: string;
  /** The service's one container. */
  containers: readonly IGcpServiceContainer[];
}

/** The parsed `service.yaml` the GCP template spec asserts on (appendix §D.3). */
export interface IGcpServiceTemplate {
  /** The service's name. */
  metadata: IGcpServiceMetadata;
  /** The service's revision template. */
  spec: IGcpServiceSpec;
}

/** The service's own metadata. */
export interface IGcpServiceMetadata {
  /** The service's name. */
  name: string;
}

/** The service's spec. */
export interface IGcpServiceSpec {
  /** The revision template. */
  template: IGcpServiceRevisionTemplate;
}
