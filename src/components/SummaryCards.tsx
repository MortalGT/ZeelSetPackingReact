/**
 * Three stat cards: Total Records, Success Count, Failure Count.
 */
import { Card, CardContent, Stack, Typography } from '@mui/material';
import { UploadSummary } from '../types';

interface SummaryCardsProps {
  summary: UploadSummary;
}

function StatCard({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <Card variant="outlined" sx={{ flex: 1, textAlign: 'center' }}>
      <CardContent>
        <Typography variant="h4" sx={{ color, fontWeight: 700 }}>
          {value}
        </Typography>
        <Typography variant="body2" color="text.secondary">
          {label}
        </Typography>
      </CardContent>
    </Card>
  );
}

export default function SummaryCards({ summary }: SummaryCardsProps) {
  return (
    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
      <StatCard label="Total Records" value={summary.total} color="text.primary" />
      <StatCard label="Success" value={summary.success} color="success.main" />
      <StatCard label="Failed" value={summary.failed} color="error.main" />
    </Stack>
  );
}
