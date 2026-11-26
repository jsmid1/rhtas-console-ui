import { Card, CardBody } from "@patternfly/react-core";
import { StatusDot } from "./StatusDot";
import { statusLabel, statusToSeverity, type ServiceStatus } from "../utils";
import "./ServiceStatusCard.css";

interface ServiceStatusCardProps {
  name: string;
  status: ServiceStatus;
  summary?: string;
  onClick?: () => void;
  isSelected?: boolean;
}

export const ServiceStatusCard: React.FC<ServiceStatusCardProps> = ({ name, status, summary, onClick, isSelected }) => (
  <Card
    isFullHeight
    className={`system-health-service-card${isSelected ? " system-health-service-card--selected" : ""}`}
    aria-label={`${name} status: ${statusLabel(status)}`}
    component={onClick ? "button" : "div"}
    onClick={onClick}
    type={onClick ? "button" : undefined}
    aria-haspopup={onClick ? "dialog" : undefined}
    aria-expanded={onClick ? Boolean(isSelected) : undefined}
    aria-controls={onClick ? "system-health-service-detail-drawer" : undefined}
  >
    <CardBody component="span">
      <span className="system-health-service-card__name">
        <StatusDot severity={statusToSeverity(status)} />
        <span>{name}</span>
      </span>
      <span className="system-health-service-card__status">{statusLabel(status)}</span>
      {summary && <small className="system-health-service-card__summary">{summary}</small>}
    </CardBody>
  </Card>
);
