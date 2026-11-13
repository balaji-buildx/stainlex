import { createConfigModule } from '@stainlex/config';
import { createOpenapiModule, NodeRemoteDocumentFetcher } from '@stainlex/openapi';
import { createSdkModelModule, defaultInitialisms, type ICasingModel } from '@stainlex/sdk-model';
import { createSourcePositionsModule } from '@stainlex/source-positions';
import { describe, expect, it } from 'vitest';

import { GoNamingService } from './go-naming.service.js';

const { yamlSourceService } = createSourcePositionsModule();
const { modelNamingService } = createSdkModelModule(
  createOpenapiModule(yamlSourceService, new NodeRemoteDocumentFetcher(null)),
  createConfigModule(yamlSourceService),
);
const goNamingService = new GoNamingService(modelNamingService);
const casing: ICasingModel = { initialisms: defaultInitialisms, overrides: [] };

describe('GoNamingService exported names (M5b task 442)', () => {
  it('upper-cases the closed list of initialisms (go-output-observed-v1, "Naming")', () => {
    expect(goNamingService.toExportedName('size_gb', casing)).toBe('SizeGB');
    expect(goNamingService.toExportedName('icon_url', casing)).toBe('IconURL');
    expect(goNamingService.toExportedName('card_id', casing)).toBe('CardID');
    expect(goNamingService.toExportedName('api_key', casing)).toBe('APIKey');
    expect(goNamingService.toExportedName('gpu_cpu_ip_sms_pdf_html_mcp', casing)).toBe(
      'GPUCPUIPSMSPDFHTMLMCP',
    );
  });

  it('leaves a word outside the closed list as written, whatever the SDK model default is', () => {
    expect(goNamingService.toExportedName('disk_io_bps', casing)).toBe('DiskIoBps');
    expect(goNamingService.toExportedName('health_check_tcp', casing)).toBe('HealthCheckTcp');
    expect(goNamingService.toExportedName('duration_ms', casing)).toBe('DurationMs');
    expect(goNamingService.toExportedName('mdev_uuid', casing)).toBe('MdevUuid');
    expect(goNamingService.toExportedName('sdk_ai', casing)).toBe('SdkAi');
  });

  it('applies the config casing: an added initialism joins the list, a removed one leaves it', () => {
    const custom: ICasingModel = {
      initialisms: [...defaultInitialisms.filter((word) => word !== 'url'), 'tcp'],
      overrides: [],
    };
    expect(goNamingService.toExportedName('health_check_tcp', custom)).toBe('HealthCheckTCP');
    expect(goNamingService.toExportedName('icon_url', custom)).toBe('IconUrl');
  });

  it('names a local identifier in camelCase and escapes a Go keyword', () => {
    expect(goNamingService.toLocalName('card_id', casing)).toBe('cardID');
    expect(goNamingService.toLocalName('type', casing)).toBe('type_');
    expect(goNamingService.toLocalName('range', casing)).toBe('range_');
  });

  it('names a service, its constructor and its file with no separator', () => {
    expect(goNamingService.toServiceName('cards', casing)).toBe('CardService');
    expect(goNamingService.toServiceConstructorName('cards', casing)).toBe('NewCardService');
    expect(goNamingService.toResourceFilePath('card_balances', casing)).toBe('cardbalance.go');
  });
});

describe('GoNamingService.toEnumConstantName (M5b task 442)', () => {
  it('drops the separators, capitalises the next letter and keeps digits', () => {
    expect(goNamingService.toEnumConstantName('Model', 'claude-opus-4-6', casing)).toBe(
      'ModelClaudeOpus4_6',
    );
    expect(
      goNamingService.toEnumConstantName('MessageEventType', 'message.delivery_attempted', casing),
    ).toBe('MessageEventTypeMessageDeliveryAttempted');
  });

  it('upper-cases JPEG in an enum value', () => {
    expect(
      goNamingService.toEnumConstantName('Base64ImageSourceMediaType', 'image/jpeg', casing),
    ).toBe('Base64ImageSourceMediaTypeImageJPEG');
  });

  it('cases a capitalised value as words (L:transaction.go:315@008aeaf)', () => {
    expect(
      goNamingService.toEnumConstantName(
        'CardholderAuthenticationLiabilityShift',
        'TOKEN_AUTHENTICATED',
        casing,
      ),
    ).toBe('CardholderAuthenticationLiabilityShiftTokenAuthenticated');
  });

  it('builds the lithic-go v1 name of the three observed digit-leading values (ON-50)', () => {
    expect(goNamingService.toEnumConstantName('ParametersInterval', '7D', casing)).toBe(
      'ParametersInterval7D',
    );
    expect(goNamingService.toEnumConstantName('ParametersInterval', '30D', casing)).toBe(
      'ParametersInterval30D',
    );
    expect(goNamingService.toEnumConstantName('CardNewParamsShippingMethod', '2_DAY', casing)).toBe(
      'CardNewParamsShippingMethod2Day',
    );
    expect(
      goNamingService.toEnumConstantName(
        'CardholderAuthenticationLiabilityShift',
        '3DS_AUTHENTICATED',
        casing,
      ),
    ).toBe('CardholderAuthenticationLiabilityShift3DSAuthenticated');
  });

  it('refuses a digit-leading value whose casing no SDK shows, and a value it cannot spell', () => {
    expect(goNamingService.toEnumConstantName('CacheControlEphemeralTTL', '5m', casing)).toBeNull();
    expect(goNamingService.toEnumConstantName('Interval', '1h', casing)).toBeNull();
    expect(goNamingService.toEnumConstantName('Kind', 'a+b', casing)).toBeNull();
    expect(goNamingService.toEnumConstantName('Kind', '', casing)).toBeNull();
    expect(goNamingService.toEnumConstantName('Kind', '-1', casing)).toBeNull();
  });
});
