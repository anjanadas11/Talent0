import PDFDocument from 'pdfkit';
import { prisma } from '../database/prisma';
import { evaluationEngineService } from './evaluationEngine.service';
import { UserRole } from '@talento/shared';

export interface GenerateReportOptions {
  requestUser: {
    userId: string;
    role: UserRole;
    organizationId?: string;
    email?: string;
  };
}

export class CandidateReportService {
  /**
   * Generate Executive Candidate Intelligence Report PDF
   */
  async generateExecutiveReportPdf(attemptId: string, options: GenerateReportOptions): Promise<Buffer> {
    const { requestUser } = options;

    const attempt = await prisma.candidateAttempt.findUnique({
      where: { id: attemptId },
      include: {
        candidate: true,
        assessment: {
          include: {
            organization: true,
            rounds: { orderBy: { roundOrder: 'asc' } },
          },
        },
        intelligenceProfile: {
          include: {
            decisions: {
              where: { isLatest: true },
              include: { recruiter: true },
            },
          },
        },
      },
    });

    if (!attempt) {
      throw new Error(`CandidateAttempt ${attemptId} not found`);
    }

    // Enforce organization tenant isolation
    if (
      requestUser.role !== UserRole.ADMIN &&
      requestUser.organizationId &&
      attempt.assessment.organizationId !== requestUser.organizationId
    ) {
      throw new Error('Access denied: Candidate attempt does not belong to your organization');
    }

    // Resolve or generate intelligence profile
    let profile = attempt.intelligenceProfile;
    if (!profile) {
      const created = await evaluationEngineService.aggregateIntelligenceProfile(attemptId);
      profile = await prisma.candidateIntelligenceProfile.findUnique({
        where: { id: created.id },
        include: {
          decisions: {
            where: { isLatest: true },
            include: { recruiter: true },
          },
        },
      });
    }

    const candidate = attempt.candidate;
    const assessment = attempt.assessment;
    const keyStrengths = (profile?.keyStrengths as any[]) || [];
    const skillGaps = (profile?.skillGaps as any[]) || [];
    const recommendations = (profile?.recommendations as any[]) || [];
    const competencyBreakdown = (profile?.competencyBreakdown as Record<string, any>) || {};
    const roundScores = (profile?.roundScores as any[]) || [];
    const latestDecision = profile?.decisions && profile.decisions.length > 0 ? profile.decisions[0] : null;

    return await new Promise<Buffer>((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, bottom: 40, left: 45, right: 45 },
        bufferPages: true,
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', (err) => reject(err));

      // ---------------------------------------------------------------
      // 1. HEADER & BRANDING
      // ---------------------------------------------------------------
      doc.rect(0, 0, doc.page.width, 8).fill('#2563EB'); // Blue accent bar

      doc.fillColor('#0F172A').fontSize(22).font('Helvetica-Bold').text('TALENTO', 45, 25);
      doc.fillColor('#64748B').fontSize(9).font('Helvetica').text('AI Assessment & Candidate Intelligence Platform', 45, 50);

      doc.fillColor('#64748B').fontSize(8).text(`Organization: ${assessment.organization.name}`, 380, 28, { align: 'right' });
      doc.fillColor('#64748B').fontSize(8).text(`Generated: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}`, 380, 42, { align: 'right' });

      doc.moveTo(45, 68).lineTo(doc.page.width - 45, 68).strokeColor('#E2E8F0').lineWidth(1).stroke();

      // ---------------------------------------------------------------
      // 2. DOCUMENT TITLE & CANDIDATE OVERVIEW
      // ---------------------------------------------------------------
      doc.moveDown(1.5);
      doc.fillColor('#1E293B').fontSize(16).font('Helvetica-Bold').text('Executive Candidate Intelligence Report', 45, 80);

      // Candidate Card Box
      doc.rect(45, 105, doc.page.width - 90, 75).fillAndStroke('#F8FAFC', '#E2E8F0');

      doc.fillColor('#475569').fontSize(8).font('Helvetica-Bold').text('CANDIDATE NAME', 60, 118);
      doc.fillColor('#0F172A').fontSize(12).font('Helvetica-Bold').text(`${candidate.firstName} ${candidate.lastName}`, 60, 130);
      doc.fillColor('#64748B').fontSize(9).font('Helvetica').text(candidate.email, 60, 146);

      doc.fillColor('#475569').fontSize(8).font('Helvetica-Bold').text('TARGET ROLE', 230, 118);
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text(assessment.role, 230, 130);
      doc.fillColor('#64748B').fontSize(9).font('Helvetica').text(assessment.title, 230, 146);

      doc.fillColor('#475569').fontSize(8).font('Helvetica-Bold').text('COMPETENCY SCORE', 420, 118);
      const scoreColor = (profile?.overallScore || 0) >= 70 ? '#16A34A' : '#D97706';
      doc.fillColor(scoreColor).fontSize(18).font('Helvetica-Bold').text(`${profile?.overallScore || 0}/100`, 420, 130);
      doc.fillColor('#64748B').fontSize(8).font('Helvetica').text(`Evidence Ratio: ${((profile?.evidenceCoverageRatio || 1) * 100).toFixed(0)}%`, 420, 150);

      // ---------------------------------------------------------------
      // 3. EXECUTIVE SUMMARY
      // ---------------------------------------------------------------
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Executive Evaluation Summary', 45, 195);
      doc.fillColor('#334155').fontSize(9).font('Helvetica').text(profile?.summary || 'Evaluation completed across configured interview rounds.', 45, 212, {
        width: doc.page.width - 90,
        lineGap: 3,
      });

      // ---------------------------------------------------------------
      // 4. ROUND PERFORMANCE TABLE
      // ---------------------------------------------------------------
      let y = doc.y + 15;
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Interview Round Breakdown', 45, y);
      y += 18;

      // Table Header
      doc.rect(45, y, doc.page.width - 90, 20).fill('#F1F5F9');
      doc.fillColor('#475569').fontSize(8).font('Helvetica-Bold');
      doc.text('ROUND', 55, y + 6);
      doc.text('TYPE', 180, y + 6);
      doc.text('WEIGHT', 320, y + 6);
      doc.text('SCORE', 440, y + 6);
      y += 20;

      // Table Rows
      doc.font('Helvetica').fontSize(9);
      for (const r of roundScores) {
        doc.fillColor('#0F172A').text(`Round ${r.roundOrder}: ${r.roundTitle}`, 55, y + 6);
        doc.fillColor('#64748B').text(r.roundType, 180, y + 6);
        doc.fillColor('#64748B').text(`${r.weight}%`, 320, y + 6);
        const rColor = r.score >= 70 ? '#16A34A' : '#D97706';
        doc.fillColor(rColor).font('Helvetica-Bold').text(`${r.score}/100`, 440, y + 6);
        doc.font('Helvetica');

        y += 20;
        doc.moveTo(45, y).lineTo(doc.page.width - 45, y).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
      }

      // ---------------------------------------------------------------
      // 5. COMPETENCY SCORES TABLE
      // ---------------------------------------------------------------
      y += 15;
      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Competency Evaluation & Evidence Matrix', 45, y);
      y += 18;

      doc.rect(45, y, doc.page.width - 90, 20).fill('#F1F5F9');
      doc.fillColor('#475569').fontSize(8).font('Helvetica-Bold');
      doc.text('COMPETENCY', 55, y + 6);
      doc.text('CATEGORY', 180, y + 6);
      doc.text('LEVEL', 300, y + 6);
      doc.text('SCORE', 440, y + 6);
      y += 20;

      doc.font('Helvetica').fontSize(8.5);
      for (const [name, comp] of Object.entries(competencyBreakdown)) {
        if (y > 720) {
          doc.addPage();
          y = 45;
        }

        doc.fillColor('#0F172A').font('Helvetica-Bold').text(name, 55, y + 5);
        doc.fillColor('#64748B').font('Helvetica').text(comp.category, 180, y + 5);
        doc.fillColor(comp.hasSufficientEvidence ? '#1E293B' : '#94A3B8').text(comp.level, 300, y + 5);
        const cColor = comp.score >= 70 ? '#16A34A' : comp.score >= 50 ? '#D97706' : '#DC2626';
        doc.fillColor(comp.hasSufficientEvidence ? cColor : '#94A3B8').font('Helvetica-Bold').text(comp.hasSufficientEvidence ? `${comp.score}/100` : 'N/A', 440, y + 5);

        y += 18;
        // Evidence snippet
        doc.fillColor('#64748B').fontSize(7.5).font('Helvetica-Oblique').text(`Evidence: ${comp.evidence.slice(0, 110)}...`, 55, y, { width: doc.page.width - 110 });
        y += 14;
        doc.moveTo(45, y).lineTo(doc.page.width - 45, y).strokeColor('#F1F5F9').lineWidth(0.5).stroke();
        doc.fontSize(8.5).font('Helvetica');
      }

      // ---------------------------------------------------------------
      // 6. STRENGTHS & EVIDENCE QUOTATIONS
      // ---------------------------------------------------------------
      if (y > 660) {
        doc.addPage();
        y = 45;
      } else {
        y += 15;
      }

      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Demonstrated Strengths & Verbatim Evidence', 45, y);
      y += 16;

      for (const s of keyStrengths.slice(0, 3)) {
        if (y > 720) { doc.addPage(); y = 45; }
        doc.fillColor('#16A34A').fontSize(8.5).font('Helvetica-Bold').text(`• ${s.competency}:`, 50, y);
        doc.fillColor('#334155').font('Helvetica').text(s.strength, 60, y + 12, { width: doc.page.width - 110 });
        y += 24;
        if (s.quote) {
          doc.fillColor('#475569').fontSize(8).font('Helvetica-Oblique').text(`  "${s.quote.slice(0, 140)}"`, 65, y, { width: doc.page.width - 120 });
          y += 18;
        }
      }

      // ---------------------------------------------------------------
      // 7. SKILL GAPS & RECOMMENDATIONS
      // ---------------------------------------------------------------
      if (y > 660) {
        doc.addPage();
        y = 45;
      } else {
        y += 15;
      }

      doc.fillColor('#0F172A').fontSize(11).font('Helvetica-Bold').text('Skill Gaps & Practical Development Recommendations', 45, y);
      y += 16;

      for (const rec of recommendations.slice(0, 3)) {
        if (y > 720) { doc.addPage(); y = 45; }
        doc.fillColor('#D97706').fontSize(8.5).font('Helvetica-Bold').text(`• ${rec.competency}:`, 50, y);
        doc.fillColor('#334155').font('Helvetica').text(rec.recommendation, 60, y + 12, { width: doc.page.width - 110 });
        y += 24;
        if (rec.practicalExercise) {
          doc.fillColor('#64748B').fontSize(8).font('Helvetica').text(`  Exercise: ${rec.practicalExercise.slice(0, 140)}`, 65, y, { width: doc.page.width - 120 });
          y += 16;
        }
      }

      // ---------------------------------------------------------------
      // 8. HUMAN RECRUITER DECISION
      // ---------------------------------------------------------------
      if (y > 640) {
        doc.addPage();
        y = 45;
      } else {
        y += 15;
      }

      doc.rect(45, y, doc.page.width - 90, 75).fillAndStroke('#F8FAFC', '#CBD5E1');
      doc.fillColor('#0F172A').fontSize(10).font('Helvetica-Bold').text('RECRUITER HIRING DECISION', 55, y + 10);

      if (latestDecision) {
        const dColor = latestDecision.decision === 'HIRE' ? '#16A34A' : latestDecision.decision === 'REJECT' ? '#DC2626' : '#2563EB';
        doc.fillColor(dColor).fontSize(14).font('Helvetica-Bold').text(latestDecision.decision, 55, y + 25);
        doc.fillColor('#475569').fontSize(8).font('Helvetica').text(`Decision by: ${latestDecision.recruiter.firstName} ${latestDecision.recruiter.lastName} (${latestDecision.decidedAt.toISOString().slice(0, 10)})`, 55, y + 42);
        doc.fillColor('#334155').fontSize(8).font('Helvetica-Oblique').text(`Justification: "${latestDecision.justification}"`, 55, y + 54, { width: doc.page.width - 115 });
      } else {
        doc.fillColor('#64748B').fontSize(10).font('Helvetica-Oblique').text('PENDING RECRUITER DECISION', 55, y + 28);
        doc.fillColor('#64748B').fontSize(8).font('Helvetica').text('A human hiring decision has not yet been recorded for this candidate attempt.', 55, y + 46);
      }

      // ---------------------------------------------------------------
      // 9. FOOTER & AI LIMITATIONS DISCLAIMER
      // ---------------------------------------------------------------
      const pages = doc.bufferedPageRange();
      for (let i = 0; i < pages.count; i++) {
        doc.switchToPage(i);
        doc.moveTo(45, doc.page.height - 35).lineTo(doc.page.width - 45, doc.page.height - 35).strokeColor('#E2E8F0').lineWidth(0.5).stroke();
        doc.fillColor('#94A3B8').fontSize(7).font('Helvetica').text(
          'Confidential Assessment Intelligence • Generated by Talento • AI observations are advisory evaluation cues under human recruiter oversight',
          45,
          doc.page.height - 28
        );
        doc.text(`Page ${i + 1} of ${pages.count}`, doc.page.width - 100, doc.page.height - 28, { align: 'right' });
      }

      doc.end();
    });
  }
}

export const candidateReportService = new CandidateReportService();
