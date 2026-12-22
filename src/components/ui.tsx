import type { CSSProperties, ReactNode } from "react";
import Link from "next/link";
import {
  Badge as RadixBadge,
  Box,
  Callout,
  Card,
  Flex,
  Heading,
  Separator,
  Text,
} from "@radix-ui/themes";

type BadgeTone = "neutral" | "dark" | "warn" | "danger";

export function Badge({
  children,
  tone = "neutral",
  style,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  style?: CSSProperties;
}) {
  const color =
    tone === "danger" ? "red" : tone === "warn" ? "amber" : "gray";
  return (
    <RadixBadge
      color={color}
      variant={tone === "dark" ? "solid" : "soft"}
      radius="full"
      size="1"
      className="ui-badge"
      style={style}
    >
      {children}
    </RadixBadge>
  );
}

export function PageHead({
  title,
  description,
  action,
  badge,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  badge?: ReactNode;
}) {
  return (
    <div className="page-head">
      <div>
        <h1
          style={
            badge
              ? {
                  display: "flex",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                }
              : undefined
          }
        >
          {title}
          {badge ? (
            <>
              {" "}
              {badge}
            </>
          ) : null}
        </h1>
        {description && <p>{description}</p>}
      </div>
      {action && <div className="page-actions">{action}</div>}
    </div>
  );
}

export function Panel({
  title,
  meta,
  action,
  children,
  tight = false,
  className,
}: {
  title?: ReactNode;
  meta?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  tight?: boolean;
  className?: string;
}) {
  return (
    <Card
      size="1"
      variant="surface"
      className={`ui-panel${className ? ` ${className}` : ""}`}
    >
      {(title || meta || action) && (
        <>
          <Flex
            className="ui-panel-head"
            align="center"
            justify="between"
            gap="3"
            wrap="wrap"
          >
            <Flex align="center" gap="2" wrap="wrap">
              {title && (
                <Heading as="h2" size="3" weight="bold" className="ui-panel-title">
                  {title}
                </Heading>
              )}
              {meta}
            </Flex>
            {action && (
              <Flex align="center" gap="2" className="ui-panel-action">
                {action}
              </Flex>
            )}
          </Flex>
          <Separator size="4" className="ui-panel-sep" />
        </>
      )}
      <Box className={tight ? "ui-panel-body-tight" : "ui-panel-body"}>
        {children}
      </Box>
    </Card>
  );
}

export function StatCard({
  label,
  value,
  sub,
}: {
  label: ReactNode;
  value: ReactNode;
  sub?: ReactNode;
}) {
  return (
    <Card size="1" variant="surface" className="ui-stat-card">
      <Flex direction="column" gap="1">
        <Text size="1" weight="bold" className="ui-stat-label">
          {label}
        </Text>
        <Heading as="h3" size="7" weight="bold" className="ui-stat-value">
          {value}
        </Heading>
        {sub && (
          <Text size="1" color="gray" className="ui-stat-sub">
            {sub}
          </Text>
        )}
      </Flex>
    </Card>
  );
}

export function InfoRow({
  icon,
  title,
  subtitle,
  trailing,
  href,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  href?: string;
}) {
  const inner = (
    <Flex align="center" gap="3" className="ui-row-inner">
      {icon !== undefined && (
        <Text size="1" weight="bold" className="ui-row-icon" aria-hidden>
          {icon}
        </Text>
      )}
      <Box className="ui-row-main" flexGrow="1">
        <Text as="div" size="2" weight="medium" truncate className="ui-row-title">
          {title}
        </Text>
        {subtitle && (
          <Text as="div" size="1" color="gray" className="ui-row-sub">
            {subtitle}
          </Text>
        )}
      </Box>
      {trailing && (
        <Flex align="center" gap="2" className="ui-row-trailing">
          {trailing}
        </Flex>
      )}
    </Flex>
  );

  if (href) {
    return (
      <Link href={href} className="ui-row">
        {inner}
      </Link>
    );
  }
  return <div className="ui-row">{inner}</div>;
}

export function Notice({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "danger";
}) {
  return (
    <Callout.Root
      color={tone === "danger" ? "red" : "gray"}
      variant="soft"
      size="1"
      className="ui-notice"
    >
      <Callout.Text>{children}</Callout.Text>
    </Callout.Root>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <Flex align="center" justify="center" className="ui-empty">
      <Text size="2" color="gray">
        {children}
      </Text>
    </Flex>
  );
}
