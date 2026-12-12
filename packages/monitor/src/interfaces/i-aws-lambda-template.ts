/** A CloudFormation intrinsic in its long form, such as `{ Ref: 'MonitorBucket' }` or `{ 'Fn::GetAtt': [...] }`. */
export type AwsTemplateIntrinsic = Readonly<Record<string, string | readonly string[]>>;

/** One parameter of the written `template.yaml` (F48, M16 appendix §D.1). */
export interface IAwsTemplateParameter {
  /** The parameter's type; `String` for each environment name. */
  Type: string;
  /** `true` when the deploy masks the value; set on every environment name's parameter. */
  NoEcho?: boolean;
}

/** The asynchronous-invoke settings the function carries, so a throttled fire is dropped, not queued. */
export interface IAwsTemplateEventInvokeConfig {
  /** How many times Lambda retries a failed asynchronous invocation; `0`. */
  MaximumRetryAttempts: number;
  /** How long Lambda keeps an event before it discards it, in seconds. */
  MaximumEventAgeInSeconds: number;
}

/** The function's environment: each variable maps to a reference or a plain value. */
export interface IAwsTemplateEnvironment {
  /** The variables by name. */
  Variables: Readonly<Record<string, AwsTemplateIntrinsic | string>>;
}

/** The Lambda function's properties the template spec reads. */
export interface IAwsTemplateFunctionProperties {
  /** The function's concurrency cap; `1`. */
  ReservedConcurrentExecutions: number;
  /** The function's asynchronous-invoke settings. */
  EventInvokeConfig: IAwsTemplateEventInvokeConfig;
  /** The function's environment. */
  Environment: IAwsTemplateEnvironment;
}

/** One statement of an IAM policy document. */
export interface IAwsTemplatePolicyStatement {
  /** The actions the statement allows. */
  Action: string[];
  /** The resources the statement covers. */
  Resource: AwsTemplateIntrinsic[];
}

/** An IAM policy document. */
export interface IAwsTemplatePolicyDocument {
  /** The document's statements. */
  Statement: IAwsTemplatePolicyStatement[];
}

/** One inline policy of the role. */
export interface IAwsTemplatePolicy {
  /** The policy's document. */
  PolicyDocument: IAwsTemplatePolicyDocument;
}

/** The role's properties the template spec reads. */
export interface IAwsTemplateRoleProperties {
  /** The role's inline policies. */
  Policies: IAwsTemplatePolicy[];
}

/** The schedule's flexible window. */
export interface IAwsTemplateFlexibleWindow {
  /** `OFF` fires on the minute. */
  Mode: string;
}

/** The schedule's retry policy. */
export interface IAwsTemplateRetryPolicy {
  /** How many times the scheduler retries a failed fire; `0`. */
  MaximumRetryAttempts: number;
}

/** The schedule's target. */
export interface IAwsTemplateScheduleTarget {
  /** The target's retry policy. */
  RetryPolicy: IAwsTemplateRetryPolicy;
}

/** The schedule's properties the template spec reads. */
export interface IAwsTemplateScheduleProperties {
  /** The rate, `rate(1 minute)`. */
  ScheduleExpression: string;
  /** The flexible window, off. */
  FlexibleTimeWindow: IAwsTemplateFlexibleWindow;
  /** The target the schedule fires. */
  Target: IAwsTemplateScheduleTarget;
}

/** A resource of the written `template.yaml`. */
export interface IAwsTemplateResource<TProperties> {
  /** The resource's properties. */
  Properties: TProperties;
}

/** The resources of the written `template.yaml` the spec reads. */
export interface IAwsTemplateResources {
  /** The monitor runner. */
  MonitorFunction: IAwsTemplateResource<IAwsTemplateFunctionProperties>;
  /** The EventBridge Scheduler rule. */
  MonitorSchedule: IAwsTemplateResource<IAwsTemplateScheduleProperties>;
  /** The function's execution role. */
  MonitorRole: IAwsTemplateResource<IAwsTemplateRoleProperties>;
}

/** The parsed `template.yaml` the AWS Lambda template spec asserts on (appendix §D.1). */
export interface IAwsLambdaTemplate {
  /** One `NoEcho` parameter per environment name, and `ScheduleState`. */
  Parameters: Readonly<Record<string, IAwsTemplateParameter>>;
  /** The resources the spec reads. */
  Resources: IAwsTemplateResources;
}
