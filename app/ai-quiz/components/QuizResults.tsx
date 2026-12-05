'use client';

import React, { useState, useRef, useEffect } from "react";
import { Loader2, ArrowLeft, Download, Edit, ArrowRight, FileDown, Printer, Save, GripVertical, ArrowUp, ArrowDown, Plus, PlayCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import {
  DragDropContext,
  Draggable,
  Droppable,
  DroppableProvided,
  DraggableProvided
} from '@hello-pangea/dnd';
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { SegmentedControl } from "@/components/ui/segmented-control";
import { useLanguage } from "@/app/contexts/LanguageContext";
import { useTranslation } from "@/lib/translations";
import { isCorrectQuizAnswer, isCorrectQuizOption, type Quiz, type QuizQuestion } from '@/lib/quiz';
import { useUnsavedChanges } from '@/hooks/useUnsavedChanges';

// QuizResults component
interface QuizResultsProps {
  quiz: Quiz;
  onBack: () => void;
  onSave: (quiz: Quiz) => Promise<boolean>;
  isSaving: boolean;
}

export const QuizResults: React.FC<QuizResultsProps> = ({ 
  quiz, 
  onBack, 
  onSave,
  isSaving 
}) => {
  const [isExporting, setIsExporting] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [showAnswers, setShowAnswers] = useState(false); // Changed initial state to false for student version by default
  const [exportFormat, setExportFormat] = useState<string>('pdf');
  const [showExportOptions, setShowExportOptions] = useState(false);
  const quizContentRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportButtonRef = useRef<HTMLButtonElement>(null);
  const { toast } = useToast();
  const [isEditing, setIsEditing] = useState(false);
  const [editedQuestions, setEditedQuestions] = useState<QuizQuestion[]>(quiz.questions);
  const { language } = useLanguage();
  const { t } = useTranslation(language);
  const [showQuizInterface, setShowQuizInterface] = useState(false);
  const [userAnswers, setUserAnswers] = useState<Record<string, string | string[]>>({});
  const [quizScore, setQuizScore] = useState<number | null>(null);
  const [showUserReview, setShowUserReview] = useState(false); // New state for user's answer review

  const draftDirty = JSON.stringify(editedQuestions) !== JSON.stringify(quiz.questions);
  const confirmLeave = useUnsavedChanges(!quiz.persisted || draftDirty, isSaving);
  useEffect(() => { setEditedQuestions(quiz.questions); }, [quiz.questions]);
  const saveDraft = async () => {
    if (isSaving) return false;
    return onSave({ ...quiz, questions: editedQuestions });
  };

  // Handle clicks outside the export dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        showExportOptions && 
        exportMenuRef.current && 
        exportButtonRef.current && 
        !exportMenuRef.current.contains(event.target as Node) && 
        !exportButtonRef.current.contains(event.target as Node)
      ) {
        setShowExportOptions(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showExportOptions]);

  const handleExport = async (format: string) => {
    if (!quizContentRef.current) {
      toast({
        title: t('export_failed'),
        description: t('quiz_content_not_available'),
        variant: "destructive"
      });
      return;
    }

    if (isExporting || isSaving || isEditing) return;
    setIsExporting(true);
    try {
      // Create a clone of the quiz content to modify for export
      const element = quizContentRef.current.cloneNode(true) as HTMLElement;
      
      // Remove any buttons or interactive elements
      const buttonsToRemove = element.querySelectorAll('button');
      buttonsToRemove.forEach(button => button.remove());
      
      // 使用測驗主題作為檔名，移除非法字符並轉換為小寫
      const safeTitle = quiz.title
        .trim()
        .replace(/[\\/:*?"<>|]/g, '') // 移除文件系統不允許的字符
        .replace(/\s+/g, '_'); // 將空格替換為下劃線
      
      switch (format) {
        case 'microsoft-word': {
          // 動態導入docx庫，避免SSR問題
          await import('docx').then(async (docx) => {
            try {
              // Create Document with explicit typing
              // Add questions directly to the first section we created above
              const questionParagraphs: any[] = [];
              
              // Create all question paragraphs first
              quiz.questions.forEach((question, index) => {                
                // Add question title
                questionParagraphs.push(
                  new docx.Paragraph({
                    text: `Question ${index + 1}: ${question.questionText}`,
                    heading: docx.HeadingLevel.HEADING_2
                  })
                );
                
                // Add options
                question.options.forEach(option => {
                  const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
                  
                  questionParagraphs.push(
                    new docx.Paragraph({
                      children: [
                        new docx.TextRun({
                          text: `${option.id.toUpperCase()}. ${option.text}`,
                          bold: isCorrect && showAnswers,
                          color: isCorrect && showAnswers ? "2E7D32" : "000000"
                        }),
                        new docx.TextRun({
                          text: isCorrect && showAnswers ? " ✓" : "",
                          bold: true,
                          color: "2E7D32"
                        })
                      ],
                      indent: { left: 720 }
                    })
                  );
                });
                
                // Add explanation (if in teacher mode)
                if (showAnswers) {
                  questionParagraphs.push(
                    new docx.Paragraph({
                      children: [
                        new docx.TextRun({
                          text: t('explanation_colon'),
                          bold: true
                        })
                      ]
                    }),
                    new docx.Paragraph({
                      text: question.explanation,
                      indent: { left: 720 }
                    })
                  );
                }
                
                // Add separator
                questionParagraphs.push(new docx.Paragraph({}));
              });
              
              // Create a new document with all content in one section
              const doc = new docx.Document({
                sections: [{
                  properties: {},
                  children: [
                    // Title
                    new docx.Paragraph({
                      text: quiz.title,
                      heading: docx.HeadingLevel.HEADING_1,
                      alignment: docx.AlignmentType.CENTER
                    }),
                    
                    // Subtitle
                    new docx.Paragraph({
                      text: `${quiz.questions.length} Questions`,
                      alignment: docx.AlignmentType.CENTER
                    }),
                    
                    // All questions
                    ...questionParagraphs
                  ]
                }]
              });
              
              // Convert to Blob and download
              const buffer = await docx.Packer.toBuffer(doc);
              const blob = new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `${safeTitle}.docx`;
              link.click();
              
              toast({
                title: t('word_file_downloaded'),
                description: t('word_file_generated_desc'),
                duration: 5000,
              });

              setTimeout(() => URL.revokeObjectURL(url), 100);
            } catch (error) {
              console.error("Word document generation error:", error);
              toast({
                title: t('export_failed'),
                description: t('word_doc_generation_failed'),
                variant: "destructive",
              });
            }
          }).catch(error => {
            console.error("Word document import error:", error);
            toast({
              title: t('export_failed'),
              description: t('word_doc_generation_failed'),
              variant: "destructive",
            });
          });
          break;
        }
        
        case 'google-docs': {
          // 為 Google Docs 準備適合的 HTML 格式
          const styles = `
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; }
              .quiz-title { font-size: 24px; font-weight: bold; text-align: center; margin-bottom: 20px; }
              .quiz-subtitle { font-size: 16px; text-align: center; margin-bottom: 30px; color: #666; }
              .question { margin-bottom: 30px; }
              .question-text { font-weight: bold; margin-bottom: 10px; }
              .options { margin-left: 20px; }
              .option { margin-bottom: 5px; }
              .correct { color: #34a853; font-weight: bold; }
              .explanation { background-color: #f8f9fa; padding: 10px; border-left: 4px solid #4285f4; margin-top: 10px; }
            </style>
          `;

          // 手動構建更適合 Google Docs 的內容
          let docContent = `
            <html>
            <head>
              <meta charset="UTF-8">
              <title>${quiz.title}</title>
              ${styles}
            </head>
            <body>
              <div class="quiz-title">${quiz.title}</div>
              <div class="quiz-subtitle">${quiz.questions.length} Questions - Generated on ${new Date().toLocaleDateString()}</div>
          `;

          // 添加每個問題
          quiz.questions.forEach((question, index) => {
            docContent += `
              <div class="question">
                <div class="question-text">Question ${index + 1}: ${question.questionText}</div>
                <div class="options">
            `;

            // 添加選項
            question.options.forEach(option => {
              const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
              docContent += `
                <div class="option ${isCorrect && showAnswers ? 'correct' : ''}">
                  ${option.id.toUpperCase()}. ${option.text} ${isCorrect && showAnswers ? ' ✓' : ''}
                </div>
              `;
            });

            docContent += `</div>`;

            // 如果是教師模式，顯示解釋
            if (showAnswers) {
              docContent += `
                <div class="explanation">
                  <strong>${t('explanation_colon')}</strong> ${question.explanation}
                </div>
              `;
            }

            docContent += `</div>`;
          });

          docContent += `
            </body>
            </html>
          `;

          // Open Google Docs in a new tab
          window.open('https://docs.google.com/document/create', '_blank');
          
          // Copy HTML content to clipboard and notify user
          try {
            const type = "text/html";
            const blob = new Blob([docContent], { type });
            const data = [new ClipboardItem({ [type]: blob })];
            
            navigator.clipboard.write(data).then(() => {
              toast({
                title: t('html_content_copied_title'),
                description: t('paste_with_formatting_in', { app: 'Google Docs' }),
                duration: 8000,
              });
            }).catch(async (err) => {
              console.error("HTML clipboard operation failed:", err);

              // Fallback: Copy plain text
              const plainText = quiz.title + "\n\n" +
                quiz.questions.map((q, i) =>
                  `Question ${i+1}: ${q.questionText}\n` +
                  q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                  (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
                ).join('\n\n');

              await navigator.clipboard.writeText(plainText);

              toast({
                title: t('text_content_copied_title'),
                description: t('html_copy_failed_fallback', { app: 'Google Docs' }),
                duration: 8000,
              });
            });
          } catch (err) {
            console.error("Clipboard operation failed:", err);

            // Final fallback
            const plainText = quiz.title + "\n\n" +
              quiz.questions.map((q, i) =>
                `Question ${i+1}: ${q.questionText}\n` +
                q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
              ).join('\n\n');

            try {
              navigator.clipboard.writeText(plainText);
              toast({
                title: t('text_content_copied_title'),
                description: t('paste_content_in', { app: 'Google Docs' }),
                duration: 5000,
              });
            } catch (finalErr) {
              toast({
                title: t('copy_failed_title'),
                description: t('copy_failed'),
                variant: "destructive",
                duration: 5000,
              });
            }
          }

          break;
        }
        
        case 'microsoft-powerpoint': {
          try {
            const { downloadQuizPowerPoint } = await import('@/lib/powerpoint');
            await downloadQuizPowerPoint(`${safeTitle}.pptx`, {
              title: quiz.title,
              questions: quiz.questions,
              showAnswers,
              explanationLabel: t('explanation_colon'),
              generatedOn: new Date().toLocaleDateString(),
            });
            toast({
              title: t('pptx_file_downloaded'),
              description: t('pptx_file_generated_desc'),
              duration: 5000,
            });
          } catch (error) {
            console.error("PowerPoint generation error:", error);
            toast({
              title: t('export_failed'),
              description: t('pptx_generation_failed'),
              variant: "destructive",
            });
          }
          break;
        }
        
        case 'google-slides': {
          // 為 Google Slides 準備適合的 HTML 格式
          const styles = `
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; }
              .quiz-title { font-size: 24px; font-weight: bold; text-align: center; margin-bottom: 20px; }
              .quiz-subtitle { font-size: 16px; text-align: center; margin-bottom: 30px; color: #666; }
              .question { margin-bottom: 30px; }
              .question-text { font-weight: bold; margin-bottom: 10px; }
              .options { margin-left: 20px; }
              .option { margin-bottom: 5px; }
              .correct { color: #34a853; font-weight: bold; }
              .explanation { background-color: #f8f9fa; padding: 10px; border-left: 4px solid #4285f4; margin-top: 10px; }
            </style>
          `;

          // 手動構建更適合 Google Slides 的內容
          let docContent = `
            <html>
            <head>
              <meta charset="UTF-8">
              <title>${quiz.title}</title>
              ${styles}
            </head>
            <body>
              <div class="quiz-title">${quiz.title}</div>
              <div class="quiz-subtitle">${quiz.questions.length} Questions - Generated on ${new Date().toLocaleDateString()}</div>
          `;

          // 添加每個問題
          quiz.questions.forEach((question, index) => {
            docContent += `
              <div class="question">
                <div class="question-text">Question ${index + 1}: ${question.questionText}</div>
                <div class="options">
            `;

            // 添加選項
            question.options.forEach(option => {
              const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
              docContent += `
                <div class="option ${isCorrect && showAnswers ? 'correct' : ''}">
                  ${option.id.toUpperCase()}. ${option.text} ${isCorrect && showAnswers ? ' ✓' : ''}
                </div>
              `;
            });
            
            docContent += `</div>`;
            
            // 如果是教師模式，顯示解釋
            if (showAnswers) {
              docContent += `
                <div class="explanation">
                  <strong>${t('explanation_colon')}</strong> ${question.explanation}
                </div>
              `;
            }
            
            docContent += `</div>`;
          });

          docContent += `
              </body>
            </html>
          `;
          
          // Open Google Slides in a new tab
          window.open('https://docs.google.com/presentation/create', '_blank');
          
          // Copy HTML content to clipboard and notify user
          try {
            const type = "text/html";
            const blob = new Blob([docContent], { type });
            const data = [new ClipboardItem({ [type]: blob })];
            
            navigator.clipboard.write(data).then(() => {
              toast({
                title: t('content_copied_title'),
                description: t('paste_with_formatting_in', { app: 'Google Slides' }),
                duration: 8000,
              });
            }).catch(async (err) => {
              console.error("HTML clipboard operation failed:", err);

              // Fallback: Copy plain text
              const plainText = quiz.title + "\n\n" +
                quiz.questions.map((q, i) =>
                  `Question ${i+1}: ${q.questionText}\n` +
                  q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                  (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
                ).join('\n\n');

              await navigator.clipboard.writeText(plainText);

          toast({
                title: t('text_content_copied_title'),
                description: t('html_copy_failed_fallback', { app: 'Google Slides' }),
                duration: 8000,
              });
            });
          } catch (err) {
            console.error("Clipboard operation failed:", err);

            // Final fallback
            const plainText = quiz.title + "\n\n" +
              quiz.questions.map((q, i) =>
                `Question ${i+1}: ${q.questionText}\n` +
                q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
              ).join('\n\n');

            try {
              navigator.clipboard.writeText(plainText);
            toast({
                title: t('text_content_copied_title'),
                description: t('paste_content_in', { app: 'Google Slides' }),
                duration: 5000,
              });
            } catch (finalErr) {
              toast({
                title: t('copy_failed_title'),
                description: t('copy_failed'),
                variant: "destructive",
                duration: 5000,
              });
            }
          }

          break;
        }

        case 'google-forms': {
          // 為 Google Forms 準備適合的 HTML 格式
          const styles = `
            <style>
              body { font-family: Arial, sans-serif; line-height: 1.6; }
              .quiz-title { font-size: 24px; font-weight: bold; text-align: center; margin-bottom: 20px; }
              .quiz-subtitle { font-size: 16px; text-align: center; margin-bottom: 30px; color: #666; }
              .question { margin-bottom: 30px; }
              .question-text { font-weight: bold; margin-bottom: 10px; }
              .options { margin-left: 20px; }
              .option { margin-bottom: 5px; }
              .correct { color: #34a853; font-weight: bold; }
              .explanation { background-color: #f8f9fa; padding: 10px; border-left: 4px solid #4285f4; margin-top: 10px; }
            </style>
          `;

          // 手動構建更適合 Google Forms 的內容
          let docContent = `
            <html>
            <head>
              <meta charset="UTF-8">
              <title>${quiz.title}</title>
              ${styles}
            </head>
            <body>
              <div class="quiz-title">${quiz.title}</div>
              <div class="quiz-subtitle">${quiz.questions.length} Questions - Generated on ${new Date().toLocaleDateString()}</div>
          `;

          // 添加每個問題
          quiz.questions.forEach((question, index) => {
            docContent += `
              <div class="question">
                <div class="question-text">Question ${index + 1}: ${question.questionText}</div>
                <div class="options">
            `;

            // 添加選項
            question.options.forEach(option => {
              const isCorrect = isCorrectQuizOption(option.id, question.correctAnswer);
              docContent += `
                <div class="option ${isCorrect && showAnswers ? 'correct' : ''}">
                  ${option.id.toUpperCase()}. ${option.text} ${isCorrect && showAnswers ? ' ✓' : ''}
                </div>
              `;
            });

            docContent += `</div>`;

            // 如果是教師模式，顯示解釋
            if (showAnswers) {
              docContent += `
                <div class="explanation">
                  <strong>${t('explanation_colon')}</strong> ${question.explanation}
                </div>
              `;
            }

            docContent += `</div>`;
          });

          docContent += `
            </body>
            </html>
          `;

          // Open Google Forms in a new tab
          window.open('https://docs.google.com/forms/create', '_blank');
          
          // Copy HTML content to clipboard and notify user
          try {
            const type = "text/html";
            const blob = new Blob([docContent], { type });
            const data = [new ClipboardItem({ [type]: blob })];
            
            navigator.clipboard.write(data).then(() => {
            toast({
              title: t('content_copied_title'),
                description: t('paste_with_formatting_in', { app: 'Google Forms' }),
                duration: 8000,
              });
            }).catch(async (err) => {
              console.error("HTML clipboard operation failed:", err);

              // Fallback: Copy plain text
              const plainText = quiz.title + "\n\n" +
                quiz.questions.map((q, i) =>
                  `Question ${i+1}: ${q.questionText}\n` +
                  q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                  (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
                ).join('\n\n');

              await navigator.clipboard.writeText(plainText);

              toast({
                title: t('text_content_copied_title'),
                description: t('html_copy_failed_fallback', { app: 'Google Forms' }),
                duration: 8000,
              });
            });
          } catch (err) {
            console.error("Clipboard operation failed:", err);

            // Final fallback
            const plainText = quiz.title + "\n\n" +
              quiz.questions.map((q, i) =>
                `Question ${i+1}: ${q.questionText}\n` +
                q.options.map(o => `${o.id.toUpperCase()}. ${o.text}${isCorrectQuizOption(o.id, q.correctAnswer) && showAnswers ? ' ✓' : ''}`).join('\n') +
                (showAnswers ? `\n\n${t('explanation_colon')} ${q.explanation}` : '')
              ).join('\n\n');

            try {
              navigator.clipboard.writeText(plainText);
              toast({
                title: t('text_content_copied_title'),
                description: t('paste_content_in', { app: 'Google Forms' }),
                duration: 5000,
              });
            } catch (finalErr) {
              toast({
                title: t('copy_failed_title'),
                description: t('copy_failed'),
                variant: "destructive",
                duration: 5000,
              });
            }
          }

          break;
        }

        case 'pdf': {
          const pdfModule = await import('html2pdf.js');
          const html2pdfLib = pdfModule.default;
          // PDF export options
          const exportOptions = {
            margin: [10, 10, 10, 10] as [number, number, number, number],
            filename: `${safeTitle}.pdf`,
            image: { type: 'jpeg' as const, quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm' as const, format: 'a4', orientation: 'portrait' as const }
          };
          
          // Apply special PDF fixes for number alignment
          const styleFixForPDF = document.createElement('style');
          styleFixForPDF.textContent = `
            /* Number circle alignment fixes for PDF */
            .rounded-full {
              position: relative !important;
              display: inline-flex !important;
              align-items: center !important;
              justify-content: center !important;
            }
            .rounded-full > span {
              position: absolute !important;
              left: 50% !important;
              top: 50% !important;
              transform: translate(-50%, -50%) !important;
              display: inline-block !important;
              line-height: 1 !important;
              width: auto !important;
              height: auto !important;
            }
          `;
          element.appendChild(styleFixForPDF);
          
          // Generate and download the PDF
          try {
          await html2pdfLib().from(element).set(exportOptions).save();
      
      toast({
              title: t('pdf_file_downloaded'),
              description: t('pdf_file_generated_desc'),
              duration: 5000,
            });
          } catch (pdfError) {
            console.error("PDF generation error:", pdfError);
            toast({
              title: t('export_failed'),
              description: t('pdf_generation_failed'),
              variant: "destructive",
            });
          }
          break;
        }
      }
    } catch (error) {
      console.error("Export error:", error);
      toast({
        title: t('export_failed'),
        description: t('export_failed_generic'),
        variant: "destructive",
      });
    } finally {
      setIsExporting(false);
      setShowExportOptions(false);
    }
  };

  const handleGenerateStudentVersion = () => {
    setShowAnswers(!showAnswers);
    toast({
      title: showAnswers 
        ? t('student_version_activated')
        : t('teacher_version_activated'),
      description: showAnswers 
        ? t('answers_now_hidden')
        : `${t('answers_now_visible')} ${t('teacher_mode_activated')}`,
      duration: 3000,
    });
  };

  const handlePrintQuiz = () => {
    if (!quizContentRef.current) return;
    
    setIsPrinting(true);
    
    try {
      // Create a print-friendly version
      const printContent = document.createElement('div');
      printContent.innerHTML = quizContentRef.current.innerHTML;
      
      // Adjust styles for printing
      const style = document.createElement('style');
      style.textContent = `
        @media print {
          body { font-family: Arial, sans-serif; }
          .quiz-header { background: #f0f0f0 !important; color: #333 !important; padding: 15px !important; }
          .quiz-question { page-break-inside: avoid; margin-bottom: 20px; }
          .option-item { border: 1px solid #ddd; padding: 8px; margin: 4px 0; border-radius: 4px; }
          .student-answer-box { 
            border: 1px solid #aaa; 
            height: 30px; 
            margin-top: 15px;
            border-radius: 4px;
          }
          .print-hidden { display: none !important; }
        }
      `;
      
      printContent.appendChild(style);
      
      // Remove any buttons and UI elements not needed for printing
      const buttonsToRemove = printContent.querySelectorAll('button');
      buttonsToRemove.forEach(button => button.parentNode?.removeChild(button));
      
      // If in student mode, hide answers and explanations
      if (!showAnswers) {
        const correctAnswers = printContent.querySelectorAll('.correct-answer-indicator');
        correctAnswers.forEach(el => el.parentNode?.removeChild(el));
        
        const explanations = printContent.querySelectorAll('.explanation-box');
        explanations.forEach(el => el.parentNode?.removeChild(el));
        
        // Add student answer boxes
        const questionContainers = printContent.querySelectorAll('.question-container');
        questionContainers.forEach(container => {
          const answerBox = document.createElement('div');
          answerBox.className = 'student-answer-box';
          answerBox.innerHTML = '<p class="text-gray-400 text-sm ml-2 mt-1">Student answer:</p>';
          container.appendChild(answerBox);
        });
      }
      
      // Create an iframe to handle printing separately
      const printFrame = document.createElement('iframe');
      printFrame.style.position = 'fixed';
      printFrame.style.right = '0';
      printFrame.style.bottom = '0';
      printFrame.style.width = '0';
      printFrame.style.height = '0';
      printFrame.style.border = '0';
      
      document.body.appendChild(printFrame);
      
      printFrame.contentDocument?.open();
      printFrame.contentDocument?.write(`
        <html>
          <head>
            <title>${quiz.title}</title>
          </head>
          <body>
            ${printContent.innerHTML}
          </body>
        </html>
      `);
      printFrame.contentDocument?.close();
      
      // Print the iframe content
      printFrame.contentWindow?.focus();
      printFrame.contentWindow?.print();
      
      // Remove the iframe after printing
      setTimeout(() => {
        document.body.removeChild(printFrame);
        setIsPrinting(false);
      }, 500);
      
    } catch (error) {
      console.error('Printing error:', error);
      toast({
        title: t('error'),
        description: t('error_printing_quiz'),
        variant: "destructive",
      });
      setIsPrinting(false);
    }
  };

  const handleAddQuestion = () => {
    if (isSaving) return;
    const newQuestion: QuizQuestion = {
      id: crypto.randomUUID(),
      questionText: t('new_question'),
      options: [
        { id: "a", text: t('option_a') },
        { id: "b", text: t('option_b') },
        { id: "c", text: t('option_c') },
        { id: "d", text: t('option_d') }
      ],
      correctAnswer: "a",
      explanation: t('add_explanation')
    };

    setEditedQuestions([...editedQuestions, newQuestion]);
    toast({
      title: t('question_added_title'),
      description: t('question_added_to_quiz'),
    });
  };

  const moveQuestion = (index: number, direction: 'up' | 'down') => {
    if (isSaving) return;
    const newQuestions = [...editedQuestions];
    if (direction === 'up' && index > 0) {
      [newQuestions[index], newQuestions[index - 1]] = [newQuestions[index - 1], newQuestions[index]];
    } else if (direction === 'down' && index < newQuestions.length - 1) {
      [newQuestions[index], newQuestions[index + 1]] = [newQuestions[index + 1], newQuestions[index]];
    }
    setEditedQuestions(newQuestions);
  };

  const handleEditToggle = async () => {
    if (isSaving) return;
    if (isEditing && !(await saveDraft())) return;
    setIsEditing(!isEditing);
  };

  const handleQuestionEdit = (index: number, field: string, value: any) => {
    if (isSaving) return;
    const newQuestions = editedQuestions.map(question => ({ ...question, options: question.options.map(option => ({ ...option })) }));
    if (field === 'questionText') {
      newQuestions[index].questionText = value;
    } else if (field.startsWith('option-')) {
      const optionIndex = parseInt(field.split('-')[1]);
      newQuestions[index].options[optionIndex].text = value;
    } else if (field === 'correctAnswer') {
      newQuestions[index].correctAnswer = value;
    } else if (field === 'questionType') {
      newQuestions[index].questionType = value;
      // 切換題型時，重設正確答案
      newQuestions[index].correctAnswer = value === 'multiple' ? [] : '';
    } else if (field === 'explanation') {
      newQuestions[index].explanation = value;
    }
    setEditedQuestions(newQuestions);
  };

  const handleDragEnd = (result: any) => {
    if (isSaving || !result.destination) return;
    
    const items = Array.from(editedQuestions);
    const [reorderedItem] = items.splice(result.source.index, 1);
    items.splice(result.destination.index, 0, reorderedItem);
    
    setEditedQuestions(items);
  };

  // 增加一個新的函數，用於在指定索引處插入新問題
  const handleAddQuestionAtIndex = (index: number) => {
    if (isSaving) return;
    const newQuestion: QuizQuestion = {
      id: crypto.randomUUID(),
      questionText: t('new_question'),
      options: [
        { id: "a", text: t('option_a') },
        { id: "b", text: t('option_b') },
        { id: "c", text: t('option_c') },
        { id: "d", text: t('option_d') }
      ],
      correctAnswer: "a",
      explanation: t('add_explanation')
    };
    
    const newQuestions = [...editedQuestions];
    // 在指定索引後插入新問題
    newQuestions.splice(index + 1, 0, newQuestion);
    setEditedQuestions(newQuestions);
    
    toast({
      title: t('success'),
      description: t('question_added'),
    });
  };

  const handleStartQuiz = () => {
    setShowQuizInterface(true);
    setUserAnswers({});
    setQuizScore(null);
  };

  const handleAnswerChange = (questionId: string, answer: string | string[]) => {
    setUserAnswers(prev => ({ ...prev, [questionId]: answer }));
  };

  const handleSubmitQuiz = () => {
    let score = 0;
    quiz.questions.forEach(question => {
      if (isCorrectQuizAnswer(userAnswers[question.id], question.correctAnswer)) {
        score++;
      }
    });
    setQuizScore(score);
    setShowQuizInterface(false);
    // setShowUserReview(true); // We will show score first, then user can click to review
  };

  // Return statement for QuizResults component
  if (quizScore !== null && !showUserReview) { // Check !showUserReview here
    return (
      <div className="container py-8 max-w-4xl mx-auto text-center">
        <Card className="border-0 shadow-lg overflow-hidden p-8">
          <h2 className="text-3xl font-bold mb-4">{t('quiz_completed_title')}</h2>
          <p className="text-xl mb-2">{t('your_score_label')}</p>
          <p className="text-5xl font-bold text-indigo-600 mb-6">
            {quizScore} / {quiz.questions.length}
          </p>
          <Button onClick={() => {
            setShowUserReview(true);
            setQuizScore(null); // Explicitly set quizScore to null here
          }}>{t('review_my_answers_button')}</Button>
        </Card>
      </div>
    );
  }

  // New: User Review Interface
  if (showUserReview) {
    return (
      <div className="container py-8 max-w-4xl mx-auto">
        <Card className="border-0 shadow-lg overflow-hidden">
          <CardHeader className="quiz-header bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6">
            <h1 className="text-2xl md:text-3xl font-bold text-center">Review Your Answers: {quiz.title}</h1>
          </CardHeader>
          <CardContent className="p-6">
            {quiz.questions.map((question, index) => {
              const userAnswer = userAnswers[question.id];
              const correctAnswer = question.correctAnswer;
              const isMultiple = question.questionType === 'multiple';
              const isCorrect = isCorrectQuizAnswer(userAnswer, correctAnswer);

              return (
                <div key={question.id} className={`mb-6 pb-6 border-b ${isCorrect ? 'border-green-200' : 'border-red-200'}`}> 
                  <h3 className="text-lg font-medium text-gray-900 mb-3">
                    {index + 1}. {question.questionText}
                  </h3>
                  <div className="mb-2">
                    {question.options.map(option => {
                      const isOptionCorrect = isMultiple
                        ? Array.isArray(correctAnswer) && correctAnswer.includes(option.id)
                        : option.id === correctAnswer;
                      const isOptionSelected = isMultiple
                        ? Array.isArray(userAnswer) && userAnswer.includes(option.id)
                        : userAnswer === option.id;
                      const isBoth = isOptionCorrect && isOptionSelected;
                      return (
                        <div
                          key={option.id}
                          className={`flex items-center gap-2 p-2 rounded-md mb-1 border ${
                            isBoth
                              ? 'bg-green-50 border-green-400'
                              : isOptionCorrect
                                ? 'bg-green-50 border-green-200'
                                : isOptionSelected
                                  ? 'bg-red-50 border-red-300'
                                  : 'border-gray-200'
                          }`}
                        >
                          <span className="font-bold">{option.id.toUpperCase()}.</span>
                          <span>{option.text}</span>
                          {isOptionCorrect && (
                            <span className="ml-2 px-2 py-0.5 text-xs rounded bg-green-600 text-white">{t('correct_answer')}</span>
                          )}
                          {isOptionSelected && !isOptionCorrect && (
                            <span className="ml-2 px-2 py-0.5 text-xs rounded bg-red-500 text-white">{t('your_choice')}</span>
                          )}
                          {isBoth && (
                            <span className="ml-2 px-2 py-0.5 text-xs rounded bg-green-700 text-white">{t('correct_and_selected')}</span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                  {/* Added explanation display below */}
                  <div className="mt-2 p-3 bg-gray-50 border border-gray-200 rounded text-sm text-gray-700">
                    <strong>{t('explanation_colon')}</strong> {question.explanation}
                  </div>
                </div>
              );
            })}
            <Button onClick={() => {
              setShowUserReview(false);
              setQuizScore(null); // Ensure score is reset to show main quiz view
            }} className="w-full py-3 text-lg mt-4">
              {t('back_to_quiz_overview_button')}
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (showQuizInterface) {
    return (
      <div className="container py-8 max-w-4xl mx-auto">
        <Card className="border-0 shadow-lg overflow-hidden">
          <CardHeader className="quiz-header bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6">
            <h1 className="text-2xl md:text-3xl font-bold text-center">{quiz.title}</h1>
          </CardHeader>
          <CardContent className="p-6">
            {quiz.questions.map((question, index) => (
              <div key={question.id} className="mb-6 pb-6 border-b border-gray-200">
                <h3 className="text-lg font-medium text-gray-900 mb-3">
                  {index + 1}. {question.questionText}
                </h3>
                {question.questionType === 'multiple' ? (
                  // 複選題
                  <div className="flex flex-col gap-2">
                    {question.options.map(option => {
                      const checked = Array.isArray(userAnswers[question.id]) ? userAnswers[question.id].includes(option.id) : false;
                      return (
                        <label key={option.id} className="flex items-center gap-2 p-2 hover:bg-gray-50 rounded-md cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={e => {
                              const prevArr = userAnswers[question.id];
                              let prev: string[] = Array.isArray(prevArr) ? [...prevArr] : [];
                              if (e.target.checked) {
                                prev.push(option.id);
                              } else {
                                prev = prev.filter(id => id !== option.id);
                              }
                              handleAnswerChange(question.id, prev);
                            }}
                          />
                          <span>{option.text}</span>
                        </label>
                      );
                    })}
                  </div>
                ) : (
                  // 單選題
                  <RadioGroup 
                    value={typeof userAnswers[question.id] === 'string' ? userAnswers[question.id] as string : ""} 
                    onValueChange={(value) => handleAnswerChange(question.id, value)}
                  >
                    {question.options.map(option => (
                      <div key={option.id} className="flex items-center space-x-2 p-2 hover:bg-gray-50 rounded-md">
                        <RadioGroupItem value={option.id} id={`${question.id}-${option.id}`} />
                        <Label htmlFor={`${question.id}-${option.id}`} className="cursor-pointer w-full">
                          {option.text}
                        </Label>
                      </div>
                    ))}
                  </RadioGroup>
                )}
              </div>
            ))}
            <Button onClick={handleSubmitQuiz} className="w-full py-3 text-lg mt-4">{t('submit_quiz_button')}</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="container py-8 max-w-4xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <Button 
          variant="ghost" 
          onClick={() => { if (confirmLeave()) onBack(); }}
          className="text-indigo-700 hover:text-indigo-900 hover:bg-indigo-50"
        >
          <ArrowLeft className="mr-2 h-4 w-4" /> {t('back_to_generator')}
        </Button>
        
        <div className="flex gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateStudentVersion}
            className={cn(
              "transition-all duration-300 transform hover:scale-105",
              !showAnswers 
                ? "bg-indigo-600 text-white hover:bg-indigo-700 hover:text-white"
                : "border-indigo-300 text-indigo-700 hover:bg-indigo-50"
            )}
          >
            {t('student_version')}
          </Button>
          
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateStudentVersion}
            className={cn(
              "transition-all duration-300 transform hover:scale-105",
              showAnswers 
                ? "bg-indigo-600 text-white hover:bg-indigo-700 hover:text-white"
                : "border-indigo-300 text-indigo-700 hover:bg-indigo-50"
            )}
          >
            {t('teacher_version')}
          </Button>
        </div>
      </div>
      
      <div ref={quizContentRef}>
        <Card className="border-0 shadow-lg overflow-hidden">
          <CardHeader className="quiz-header bg-gradient-to-r from-indigo-600 to-purple-600 text-white p-6">
            <h1 className="text-2xl md:text-3xl font-bold text-center">{quiz.title}</h1>
            <p className="text-center text-white/80">{t('questions_count', { count: quiz.questions.length })}</p>
          </CardHeader>
          
          <CardContent className="p-6">
            <div className="mb-8 flex flex-col gap-4 print-hidden">
              <p className="text-indigo-900">
                {t('quiz_created_on', { date: new Date().toLocaleDateString() })}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button 
                  variant="outline" 
                  className="border-indigo-300 text-indigo-700"
                  onClick={() => void saveDraft()}
                  disabled={isSaving}
                >
                  {isSaving ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" /> {t('saving_quiz')}
                    </>
                  ) : (
                    <>
                      <Download className="mr-2 h-4 w-4" /> {t('save_quiz')}
                    </>
                  )}
                </Button>
                
                <div className="relative">
                  <Button 
                    variant="outline"
                    className="border-indigo-300 text-indigo-700"
                    onClick={() => setShowExportOptions(!showExportOptions)}
                    disabled={isExporting || isSaving || isEditing}
                    aria-expanded={showExportOptions}
                    ref={exportButtonRef}
                  >
                    {isExporting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <FileDown className="mr-2 h-4 w-4" />} {t('export_quiz')}
                  </Button>
                  
                  {showExportOptions && (
                    <div className="absolute right-0 mt-2 w-56 bg-white rounded-md shadow-lg z-50 border border-gray-200" ref={exportMenuRef}>
                      <div className="py-1">
                        <button
                          onClick={() => handleExport('microsoft-word')}
                          className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.12979372698077785 0 32.12979372698078 32" className="mr-2 size-4">
                            <path d="M30.667 2H9.333A1.333 1.333 0 0 0 8 3.333V9l12 3.5L32 9V3.333A1.333 1.333 0 0 0 30.667 2z" fill="#41a5ee"/>
                            <path d="M32 9H8v7l12 3.5L32 16z" fill="#2b7cd3"/>
                            <path d="M32 16H8v7l12 3.5L32 23z" fill="#185abd"/>
                            <path d="M32 23H8v5.667A1.333 1.333 0 0 0 9.333 30h21.334A1.333 1.333 0 0 0 32 28.667z" fill="#103f91"/>
                            <path d="M16.667 7H8v19h8.667A1.337 1.337 0 0 0 18 24.667V8.333A1.337 1.337 0 0 0 16.667 7z" opacity=".1"/>
                            <path d="M15.667 8H8v19h7.667A1.337 1.337 0 0 0 17 25.667V9.333A1.337 1.337 0 0 0 15.667 8z" opacity=".2"/>
                            <path d="M15.667 8H8v17h7.667A1.337 1.337 0 0 0 17 23.667V9.333A1.337 1.337 0 0 0 15.667 8z" opacity=".2"/>
                            <path d="M14.667 8H8v17h6.667A1.337 1.337 0 0 0 16 23.667V9.333A1.337 1.337 0 0 0 14.667 8z" opacity=".2"/>
                            <path d="M1.333 8h13.334A1.333 1.333 0 0 1 16 9.333v13.334A1.333 1.333 0 0 1 14.667 24H1.333A1.333 1.333 0 0 1 0 22.667V9.333A1.333 1.333 0 0 1 1.333 8z" fill="#185abd"/>
                            <path d="M11.95 21h-1.8l-2.1-6.9-2.2 6.9h-1.8l-2-10h1.8l1.4 7 2.1-6.8h1.5l2 6.8 1.4-7h1.7z" fill="#fff"/>
                            <path d="M0 0h32v32H0z" fill="none"/>
                          </svg>
                          Microsoft Word
                        </button>
                        <button
                          onClick={() => handleExport('google-docs')}
                          className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1818.2 2500" className="mr-2 size-4">
                            <g>
                              <path fill="#4285F4" d="M1136.4 0H170.4C79.6 0 0 79.5 0 170.5v2159.1c0 90.9 79.5 170.5 170.5 170.5h1477.3c90.9 0 170.5-79.5 170.5-170.5V681.8l-397.7-284.1L1136.4 0z"/>
                              <path fill="#F1F1F1" d="M454.5 1818.2h909.1v-113.6H454.6v113.6zm0 227.3h681.8v-113.6H454.5v113.6zm0-795.5v113.6h909.1V1250H454.5zm0 340.9h909.1v-113.6H454.6v113.6z"/>
                              <path fill="#A1C2FA" d="M1136.4 0v511.4c0 90.9 79.5 170.4 170.4 170.4h511.4L1136.4 0z"/>
                            </g>
                          </svg>
                          Google Docs
                        </button>
                        <button
                          onClick={() => handleExport('microsoft-powerpoint')}
                          className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.12979372698077785 0 32.152389301176754 32" className="mr-2 size-4">
                            <path d="M18 2A14.041 14.041 0 0 0 4 16l17.737 3.737z" fill="#ed6c47"/>
                            <path d="M18 2a14.041 14.041 0 0 1 14 14l-7 4.758L18 16z" fill="#ff8f6b"/>
                            <path d="M18 30a14.041 14.041 0 0 0 14-14H4a14.041 14.041 0 0 0 14 14z" fill="#d35230"/>
                            <path d="M16.666 7h-9.36a13.914 13.914 0 0 0 .93 19h8.43A1.337 1.337 0 0 0 18 24.667V8.333A1.337 1.337 0 0 0 16.666 7z" opacity=".1"/>
                            <path d="M15.666 8H6.54a13.906 13.906 0 0 0 2.845 19h6.282A1.337 1.337 0 0 0 17 25.667V9.333A1.337 1.337 0 0 0 15.666 8z" opacity=".2"/>
                            <path d="M15.666 8H6.54a13.89 13.89 0 0 0 .766 17h8.361A1.337 1.337 0 0 0 17 23.667V9.333A1.337 1.337 0 0 0 15.666 8z" opacity=".2"/>
                            <path d="M14.666 8H6.54a13.89 13.89 0 0 0 .766 17h7.361A1.337 1.337 0 0 0 16 23.667V9.333A1.337 1.337 0 0 0 14.666 8z" opacity=".2"/>
                            <path d="M1.333 8h13.334A1.333 1.333 0 0 1 16 9.333v13.334A1.333 1.333 0 0 1 14.667 24H1.333A1.333 1.333 0 0 1 0 22.667V9.333A1.333 1.333 0 0 1 1.333 8z" fill="#c43e1c"/>
                            <path d="M7.997 11a4.168 4.168 0 0 1 2.755.805 2.878 2.878 0 0 1 .956 2.331 2.726 2.726 0 0 1-.473 1.588 3.164 3.164 0 0 1-1.344 1.186 4.57 4.57 0 0 1-2.02.424h-1.91V21H4V11zM5.96 15.683h1.687a2.194 2.194 0 0 0 1.492-.444 1.107 1.107 0 0 0 .504-1.026q0-1.659-1.933-1.659H5.96z" fill="#f9f7f7"/>
                            <path d="M0 0h32v32H0z" fill="none"/>
                          </svg>
                          Microsoft PowerPoint
                        </button>
                        <button
                          onClick={() => handleExport('google-slides')}
                          className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 66" className="mr-2 size-4">
                            <path fill="#F4B400" d="M29.583 0H4.438A4.45 4.45 0 0 0 0 4.438v56.208a4.45 4.45 0 0 0 4.438 4.437h38.458a4.45 4.45 0 0 0 4.437-4.437V17.75L36.98 10.354z"/>
                            <path fill="#F1F1F1" d="M33.281 29.583H14.052c-1.22 0-2.219.999-2.219 2.22V51.03c0 1.22.999 2.219 2.22 2.219H33.28c1.22 0 2.219-.998 2.219-2.219V31.802c0-1.22-.998-2.219-2.219-2.219m-.74 17.01h-17.75V36.24h17.75z"/>
                            <path fill="#FADA80" d="M29.583 0v13.313a4.436 4.436 0 0 0 4.438 4.437h13.312z"/>
                          </svg>
                          Google Slides
                        </button>
                        <button
                          onClick={() => handleExport('google-forms')}
                          className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1904.8 2500" className="mr-2 size-4">
                            <g>
                              <path fill="#673AB7" d="M1190.5 0H178.6C83.3 0 0 83.3 0 178.6v2142.9c0 95.2 83.3 178.6 178.6 178.6h1547.6c95.2 0 178.6-83.3 178.6-178.6V714.3l-416.7-297.6L1190.5 0z"/>
                              <path fill="#F1F1F1" d="M714.3 1845.2h714.3v-119H714.3v119zm0-773.8v119h714.3v-119H714.3zm-107.2 59.6c0 47.6-35.7 95.2-95.2 95.2s-95.2-35.7-95.2-95.2c0-59.5 35.7-95.2 95.2-95.2s95.2 35.7 95.2 95.2zm0 333.3c0 47.6-35.7 95.2-95.2 95.2s-95.2-35.7-95.2-95.2c0-59.5 35.7-95.2 95.2-95.2s95.2 35.7 95.2 95.2zm0 321.4c0 47.6-35.7 95.2-95.2 95.2s-95.2-35.7-95.2-95.2c0-59.5 35.7-95.2 95.2-95.2s95.2 35.7 95.2 95.2zm107.2-238.1h714.3v-119.1H714.3v119.1z"/>
                              <path fill="#B39DDB" d="M1190.5 0v535.7c0 95.2 83.3 178.6 178.6 178.6h535.7L1190.5 0z"/>
                              <path fill="#FFFFFF" fillOpacity=".2" d="M178.6 0C83.3 0 0 83.3 0 178.6v11.9C0 95.2 83.3 11.9 178.6 11.9h1011.9V0H178.6z"/>
                              <path fill="#311B92" fillOpacity=".2" d="M1726.2 2488.1H178.6C83.3 2488.1 0 2404.8 0 2309.5v11.9c0 95.2 83.3 178.6 178.6 178.6h1547.6c95.2 0 178.6-83.3 178.6-178.6v-11.9c0 95.2-83.4 178.6-178.6 178.6z"/>
                              <path fill="#311B92" fillOpacity=".1" d="M1369 714.3c-95.2 0-178.6-83.3-178.6-178.6v11.9c0 95.2 83.3 178.6 178.6 178.6h535.7v-11.9H1369z"/>
                            </g>
                          </svg>
                          Google Forms
                        </button>
                        <button
                          onClick={() => handleExport('pdf')}
                          className="flex items-center px-4 py-2 text-sm text-gray-700 hover:bg-gray-100 w-full"
                        >
                          <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 75.320129 92.604164" className="mr-2 size-4">
                            <g transform="translate(53.548057 -183.975276) scale(1.4843)">
                              <path fill="#ff2116" d="M-29.632812 123.94727c-3.551967 0-6.44336 2.89347-6.44336 6.44531v49.49804c0 3.55185 2.891393 6.44532 6.44336 6.44532H8.2167969c3.5519661 0 6.4433591-2.89335 6.4433591-6.44532v-40.70117s.101353-1.19181-.416015-2.35156c-.484969-1.08711-1.275391-1.84375-1.275391-1.84375a1.0584391 1.0584391 0 0 0-.0059-.008l-9.3906254-9.21094a1.0584391 1.0584391 0 0 0-.015625-.0156s-.8017392-.76344-1.9902344-1.27344c-1.39939552-.6005-2.8417968-.53711-2.8417968-.53711l.021484-.002z"/>
                              <path fill="#f5f5f5" d="M-29.632812 126.06445h28.3789058a1.0584391 1.0584391 0 0 0 .021484 0s1.13480448.011 1.96484378.36719c.79889772.34282 1.36536982.86176 1.36914062.86524.0000125.00001.00391.004.00391.004l9.3671868 9.18945s.564354.59582.837891 1.20899c.220779.49491.234375 1.40039.234375 1.40039a1.0584391 1.0584391 0 0 0-.002.0449v40.74609c0 2.41592-1.910258 4.32813-4.3261717 4.32813H-29.632812c-2.415914 0-4.326172-1.91209-4.326172-4.32813v-49.49804c0-2.41603 1.910258-4.32813 4.326172-4.32813z"/>
                              <path fill="#ff2116" d="M-23.40766 161.09299c-1.45669-1.45669.11934-3.45839 4.39648-5.58397l2.69124-1.33743 1.04845-2.29399c.57665-1.26169 1.43729-3.32036 1.91254-4.5748l.8641-2.28082-.59546-1.68793c-.73217-2.07547-.99326-5.19438-.52872-6.31588.62923-1.51909 2.69029-1.36323 3.50626.26515.63727 1.27176.57212 3.57488-.18329 6.47946l-.6193 2.38125.5455.92604c.30003.50932 1.1764 1.71867 1.9475 2.68743l1.44924 1.80272 1.8033728-.23533c5.72900399-.74758 7.6912472.523 7.6912472 2.34476 0 2.29921-4.4984914 2.48899-8.2760865-.16423-.8499666-.59698-1.4336605-1.19001-1.4336605-1.19001s-2.3665326.48178-3.531704.79583c-1.202707.32417-1.80274.52719-3.564509 1.12186 0 0-.61814.89767-1.02094 1.55026-1.49858 2.4279-3.24833 4.43998-4.49793 5.1723-1.3991.81993-2.86584.87582-3.60433.13733zm2.28605-.81668c.81883-.50607 2.47616-2.46625 3.62341-4.28553l.46449-.73658-2.11497 1.06339c-3.26655 1.64239-4.76093 3.19033-3.98386 4.12664.43653.52598.95874.48237 2.01093-.16792zm21.21809-5.95578c.80089-.56097.68463-1.69142-.22082-2.1472-.70466-.35471-1.2726074-.42759-3.1031574-.40057-1.1249.0767-2.9337647.3034-3.2403347.37237 0 0 .993716.68678 1.434896.93922.58731.33544 2.0145161.95811 3.0565161 1.27706 1.02785.31461 1.6224.28144 2.0729-.0409zm-8.53152-3.54594c-.4847-.50952-1.30889-1.57296-1.83152-2.3632-.68353-.89643-1.02629-1.52887-1.02629-1.52887s-.4996 1.60694-.90948 2.57394l-1.27876 3.16076-.37075.71695s1.971043-.64627 2.97389-.90822c1.0621668-.27744 3.21787-.70134 3.21787-.70134zm-2.74938-11.02573c.12363-1.0375.1761-2.07346-.15724-2.59587-.9246-1.01077-2.04057-.16787-1.85154 2.23517.0636.8084.26443 2.19033.53292 3.04209l.48817 1.54863.34358-1.16638c.18897-.64151.47882-2.02015.64411-3.06364z"/>
                              <path fill="#2c2c2c" d="M-20.930423 167.83862h2.364986q1.133514 0 1.840213.2169.706698.20991 1.189489.9446.482795.72769.482795 1.75625 0 .94459-.391832 1.6233-.391833.67871-1.056548.97958-.65772.30087-2.02913.30087h-.818651v3.72941h-1.581322zm1.581322 1.22447v3.33058h.783664q1.049552 0 1.44838-.39184.405826-.39183.405826-1.27345 0-.65772-.265887-1.06355-.265884-.41282-.587747-.50378-.314866-.098-1.000572-.098zm5.50664-1.22447h2.148082q1.560333 0 2.4909318.55276.9375993.55276 1.4133973 1.6443.482791 1.09153.482791 2.42096 0 1.3994-.4338151 2.49793-.4268149 1.09153-1.3154348 1.76324-.8816233.67172-2.5189212.67172h-2.267031zm1.581326 1.26645v7.018h.657715q1.378411 0 2.001144-.9516.6227329-.95858.6227329-2.5539 0-3.5125-2.6238769-3.5125zm6.4722254-1.26645h5.30372941v1.26645H-4.2075842v2.85478h2.9807225v1.26646h-2.9807225v4.16322h-1.5813254z"/>
                            </g>
                          </svg>
                          PDF
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <Button
                  variant="outline"
                  className="border-indigo-300 text-indigo-700"
                  onClick={handleStartQuiz}
                  disabled={isEditing || isSaving}
                  // disabled={isPrinting} // Removed disabled state related to printing
                >
                    <>
                    <PlayCircle className="mr-2 h-4 w-4" /> {t('start_quiz')}
                    </>
                </Button>
                <Button 
                  variant="outline"
                  className="border-indigo-300 text-indigo-700 hover:bg-indigo-50"
                  onClick={handleEditToggle}
                  disabled={isSaving}
                >
                  {isEditing ? (
                    <>
                      <Save className="mr-2 h-4 w-4" /> {t('save_quiz_changes')}
                    </>
                  ) : (
                    <>
                      <Edit className="mr-2 h-4 w-4" /> {t('edit_quiz')}
                    </>
                  )}
                </Button>
              </div>
            </div>
            
            <fieldset disabled={isSaving} className="min-w-0">
            <DragDropContext onDragEnd={handleDragEnd}>
              <Droppable 
                droppableId="questions" 
                isDropDisabled={!isEditing || isSaving}
                isCombineEnabled={false}
                ignoreContainerClipping={false}
                type="DEFAULT"
              >
                {(provided: DroppableProvided) => (
                  <div 
                    {...provided.droppableProps} 
                    ref={provided.innerRef} 
                    className="space-y-6"
                  >
                    {editedQuestions.map((question, index) => (
                      <Draggable 
                        key={question.id} 
                        draggableId={question.id} 
                        index={index}
                        isDragDisabled={!isEditing || isSaving}
                      >
                        {(provided: DraggableProvided) => (
                          <div
                            ref={provided.innerRef}
                            {...provided.draggableProps}
                            {...provided.dragHandleProps}
                            className="mb-4"
                          >
                            <div className="question-container bg-white border border-purple-100 rounded-lg p-5 shadow-sm quiz-question">
                              <div className="flex gap-4">
                                {isEditing && (
                                  <div className="flex flex-col gap-1">
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => moveQuestion(index, 'up')}
                                      disabled={index === 0}
                                      className="h-8 w-8"
                                    >
                                      <ArrowUp className="h-4 w-4" />
                                    </Button>
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      onClick={() => moveQuestion(index, 'down')}
                                      disabled={index === editedQuestions.length - 1}
                                      className="h-8 w-8"
                                    >
                                      <ArrowDown className="h-4 w-4" />
                                    </Button>
                                  </div>
                                )}
                                <div className="bg-indigo-100 text-indigo-800 h-8 w-8 rounded-full flex items-center justify-center font-bold flex-shrink-0 relative">
                                  <span className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center leading-none">
                                    {index + 1}
                                  </span>
                                </div>
                                <div className="w-full">
                                  {isEditing ? (
                                    <Input
                                      value={question.questionText}
                                      onChange={(e) => handleQuestionEdit(index, 'questionText', e.target.value)}
                                      className="mb-4 text-lg"
                                      placeholder={t('enter_question')}
                                    />
                                  ) : (
                                    <h3 className="text-lg font-medium text-gray-900 mb-3">
                                      {question.questionText}
                                    </h3>
                                  )}
                                  
                                  {question.options && question.options.length > 0 && (
                                    <div className="grid gap-2 mb-4">
                                      {isEditing ? (
                                        <>
                                          {/* 題型選擇 */}
                                          <div className="mb-2 flex items-center gap-2">
                                            <Label className="text-xs text-gray-500">{t('question_type')}</Label>
                                            <SegmentedControl
                                              label={t('question_type')}
                                              value={question.questionType === 'multiple' ? 'multiple' : 'single'}
                                              onChange={value => handleQuestionEdit(index, 'questionType', value)}
                                              options={[
                                                { value: 'single' as const, label: t('answer_single_select') },
                                                { value: 'multiple' as const, label: t('answer_multi_select') },
                                              ]}
                                            />
                                          </div>
                                          {/* 單選/複選正確答案選擇 */}
                                          {question.questionType === 'multiple' ? (
                                            question.options.map((option, optionIndex) => (
                                              <div key={option.id} className="flex items-center gap-3 p-3 border rounded-md">
                                                <input
                                                  type="checkbox"
                                                  checked={Array.isArray(question.correctAnswer) ? question.correctAnswer.includes(option.id) : false}
                                                  onChange={e => {
                                                    let newCorrect: string[] = Array.isArray(question.correctAnswer) ? [...question.correctAnswer] : [];
                                                    if (e.target.checked) {
                                                      newCorrect.push(option.id);
                                                    } else {
                                                      newCorrect = newCorrect.filter(id => id !== option.id);
                                                    }
                                                    handleQuestionEdit(index, 'correctAnswer', newCorrect);
                                                  }}
                                                />
                                                <Input
                                                  value={option.text}
                                                  onChange={e => handleQuestionEdit(index, `option-${optionIndex}`, e.target.value)}
                                                  className="flex-1"
                                                  placeholder={`Option ${option.id.toUpperCase()}`}
                                                />
                                              </div>
                                            ))
                                          ) : (
                                            <RadioGroup
                                              value={typeof question.correctAnswer === 'string' ? question.correctAnswer : ''}
                                              onValueChange={value => handleQuestionEdit(index, 'correctAnswer', value)}
                                        >
                                          {question.options.map((option, optionIndex) => (
                                            <div key={option.id} className="flex items-center gap-3 p-3 border rounded-md">
                                              <RadioGroupItem value={option.id} id={`${question.id}-${option.id}`} />
                                              <Input
                                                value={option.text}
                                                    onChange={e => handleQuestionEdit(index, `option-${optionIndex}`, e.target.value)}
                                                className="flex-1"
                                                placeholder={`Option ${option.id.toUpperCase()}`}
                                              />
                                            </div>
                                          ))}
                                        </RadioGroup>
                                          )}
                                        </>
                                      ) : (
                                        question.options.map((option) => (
                                          <div 
                                            key={option.id}
                                            className={`option-item p-3 border rounded-md flex items-center gap-3 ${
                                              showAnswers && (
                                                (Array.isArray(question.correctAnswer) 
                                                  ? question.correctAnswer.includes(option.id)
                                                  : isCorrectQuizOption(option.id, question.correctAnswer))
                                              ) 
                                                ? "bg-green-50 border-green-300" 
                                                : "bg-white border-gray-200"
                                            }`}
                                          >
                                            <div className={`h-6 w-6 rounded-full flex items-center justify-center text-sm font-medium relative ${
                                              showAnswers && (
                                                (Array.isArray(question.correctAnswer) 
                                                  ? question.correctAnswer.includes(option.id)
                                                  : isCorrectQuizOption(option.id, question.correctAnswer))
                                              )
                                                ? "bg-green-600 text-white" 
                                                : "bg-gray-100 text-gray-700"
                                            }`}>
                                              <span className="absolute left-1/2 top-1/2 transform -translate-x-1/2 -translate-y-1/2 flex items-center justify-center leading-none">
                                                {option.id.toUpperCase()}
                                              </span>
                                            </div>
                                            <span className={showAnswers && (
                                              Array.isArray(question.correctAnswer)
                                                ? question.correctAnswer.includes(option.id)
                                                : isCorrectQuizOption(option.id, question.correctAnswer)
                                            ) ? "text-green-800 font-medium" : ""}>
                                              {option.text}
                                            </span>
                                            {showAnswers && (
                                              Array.isArray(question.correctAnswer)
                                                ? question.correctAnswer.includes(option.id)
                                                : isCorrectQuizOption(option.id, question.correctAnswer)
                                            ) && (
                                              <span className="ml-auto text-green-600 text-sm font-medium correct-answer-indicator">
                                                {t('correct_answer')}
                                              </span>
                                            )}
                                          </div>
                                        ))
                                      )}
                                    </div>
                                  )}
                                  
                                  {(showAnswers || isEditing) && (
                                    <div className="explanation-box bg-indigo-50 border border-indigo-100 rounded p-3 text-indigo-800 text-sm">
                                      <strong>{t('explanation_colon')}</strong>
                                      {isEditing ? (
                                        <Input
                                          value={question.explanation}
                                          onChange={(e) => handleQuestionEdit(index, 'explanation', e.target.value)}
                                          className="mt-2"
                                          placeholder={t('enter_explanation')}
                                        />
                                      ) : (
                                        <span className="ml-2">{question.explanation}</span>
                                      )}
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>
                            {isEditing && (
                              <div className="mt-3 flex justify-center">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleAddQuestionAtIndex(index)}
                                  className="border-dashed border-gray-300 text-gray-500 hover:text-indigo-600 hover:border-indigo-300"
                                >
                                  <Plus className="mr-1 h-3 w-3" /> {t('add_question')}
                                </Button>
                              </div>
                            )}
                          </div>
                        )}
                      </Draggable>
                    ))}
                    {provided.placeholder}
                  </div>
                )}
              </Droppable>
            </DragDropContext>
            </fieldset>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};
