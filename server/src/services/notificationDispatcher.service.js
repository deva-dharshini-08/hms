/**
 * Unified Notification Dispatcher Service
 * 
 * Manages event-driven notification generation, multi-channel dispatch (In-app, Email, SMS),
 * template variable substitution, idempotency / duplicate prevention, delivery attempt logging,
 * and safe retry handling.
 */

const Notification = require('../models/Notification');
const NotificationTemplate = require('../models/NotificationTemplate');
const emailService = require('./email.service');
const logger = require('../utils/logger');

class NotificationDispatcherService {
  /**
   * Safe Template Variable Substitution
   */
  renderTemplate(text, data = {}) {
    if (!text) return '';
    return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (match, key) => {
      return data[key] !== undefined && data[key] !== null ? String(data[key]) : match;
    });
  }

  /**
   * Dispatch a Lab Event Notification
   * 
   * @param {Object} options
   * @param {string|ObjectId} options.recipient - Target User ID
   * @param {string} options.recipientName - Target Name
   * @param {string} options.recipientRole - Target Role
   * @param {string} options.templateCode - Optional template code
   * @param {string} options.title - Explicit title if not using template
   * @param {string} options.message - Explicit message if not using template
   * @param {string} options.category - Lab subcategory
   * @param {string} options.priority - 'low' | 'medium' | 'high' | 'urgent'
   * @param {string} options.channel - 'in_app' | 'email' | 'sms' | 'push'
   * @param {ObjectId} options.relatedId - Linked record ID (e.g. LabReport ID)
   * @param {ObjectId} options.patient - Patient User ID
   * @param {string} options.patientName - Patient Name
   * @param {string} options.patientMrn - Patient MRN
   * @param {Object} options.metadata - Associated request/sample info
   * @param {boolean} options.actionRequired - Requires user action
   * @param {string} options.actionType - Action name
   * @param {ObjectId} options.sender - Initiating User ID
   * @param {string} options.senderName - Initiating User Name
   */
  async dispatch(options) {
    try {
      const {
        recipient,
        recipientName = '',
        recipientRole = 'Staff',
        recipientEmail = '',
        templateCode,
        title: explicitTitle,
        message: explicitMessage,
        category = 'general',
        priority = 'medium',
        channel = 'in_app',
        relatedId = null,
        patient = null,
        patientName = '',
        patientMrn = '',
        metadata = {},
        actionRequired = false,
        actionType = '',
        sender = null,
        senderName = 'Laboratory System',
        hospital = null,
      } = options;

      if (!recipient) {
        logger.warn('Notification dispatch aborted: Missing recipient ID');
        return null;
      }

      let finalTitle = explicitTitle;
      let finalMessage = explicitMessage;

      // Check if templateCode is provided
      if (templateCode) {
        let template = await NotificationTemplate.findOne({ code: templateCode, isActive: true });
        if (!template) {
          // Check default templates
          const defaults = NotificationTemplate.getDefaultTemplates();
          template = defaults.find((t) => t.code === templateCode);
        }

        if (template) {
          finalTitle = this.renderTemplate(template.subject, {
            ...metadata,
            patientName,
            patientMrn,
            title: explicitTitle,
          });
          finalMessage = this.renderTemplate(template.body, {
            ...metadata,
            patientName,
            patientMrn,
            message: explicitMessage,
          });
        }
      }

      finalTitle = finalTitle || 'Laboratory System Notification';
      finalMessage = finalMessage || 'New activity in the diagnostic workflow.';

      // Idempotency: Check if duplicate notification exists for the same recipient, relatedId & title within 3 minutes
      const threeMinutesAgo = new Date(Date.now() - 3 * 60 * 1000);
      const existing = await Notification.findOne({
        recipient,
        relatedId,
        title: finalTitle,
        createdAt: { $gte: threeMinutesAgo },
      });

      if (existing) {
        logger.info(`Idempotent skip: Duplicate notification recently created for recipient ${recipient} (${finalTitle})`);
        return existing;
      }

      // Generate unique notification ID (e.g. NOTIF-2026-XXXX)
      const notifCount = await Notification.countDocuments();
      const notificationId = `NOTIF-${new Date().getFullYear()}-${String(1000 + notifCount + 1).padStart(5, '0')}`;

      // In-App delivery attempt
      const attempts = [
        {
          channel: 'in_app',
          attemptedAt: new Date(),
          status: 'Delivered',
          providerResponse: 'Internal websocket/persistence confirmed',
          error: '',
          retryCount: 0,
        },
      ];

      let deliveryStatus = 'Delivered';
      let failureReason = '';

      // If email channel requested and recipientEmail available, attempt email delivery
      if ((channel === 'email' || channel === 'all') && recipientEmail) {
        try {
          if (emailService.transporter) {
            await emailService.transporter.sendMail({
              from: `"HMS Laboratory Diagnostics" <${emailService.smtpFrom || 'noreply@hms.com'}>`,
              to: recipientEmail,
              subject: finalTitle,
              text: finalMessage,
              html: `<div style="font-family:sans-serif;padding:20px;color:#0f172a;"><h2 style="color:#0891b2;">${finalTitle}</h2><p>${finalMessage}</p><hr/><small style="color:#64748b;">Hospital Management System Diagnostic Alerts</small></div>`,
            });
            attempts.push({
              channel: 'email',
              attemptedAt: new Date(),
              status: 'Delivered',
              providerResponse: 'SMTP 250 OK message accepted',
              error: '',
              retryCount: 0,
            });
          } else {
            // Simulated / development mode logging
            logger.info(`[Email Simulated] To: ${recipientEmail} | Subject: ${finalTitle}`);
            attempts.push({
              channel: 'email',
              attemptedAt: new Date(),
              status: 'Sent',
              providerResponse: 'Simulated dev console dispatch',
              error: '',
              retryCount: 0,
            });
          }
        } catch (emailErr) {
          logger.warn(`Email delivery failed for ${recipientEmail}:`, emailErr.message);
          attempts.push({
            channel: 'email',
            attemptedAt: new Date(),
            status: 'Failed',
            providerResponse: 'SMTP Connect/Send Error',
            error: emailErr.message,
            retryCount: 0,
          });
          deliveryStatus = 'Failed';
          failureReason = emailErr.message;
        }
      }

      // Create persisted notification
      const notification = await Notification.create({
        notificationId,
        recipient,
        recipientName,
        recipientRole,
        sender,
        senderName,
        title: finalTitle,
        message: finalMessage,
        type: 'lab',
        category,
        module: 'lab',
        priority,
        channel,
        channels: [channel],
        deliveryStatus,
        deliveryAttempts: attempts,
        patient,
        patientName,
        patientMrn,
        labReport: relatedId,
        relatedId,
        metadata,
        actionRequired,
        actionType,
        actionTaken: false,
        isRead: false,
        hospital,
        templateCode: templateCode || '',
        retryCount: 0,
        maxRetries: 3,
        failureReason,
      });

      return notification;
    } catch (error) {
      logger.error('Error in NotificationDispatcherService.dispatch:', error);
      return null;
    }
  }

  /**
   * Manual Retry for a Failed Notification
   */
  async retryDelivery(notificationId, actor) {
    const notification = await Notification.findById(notificationId).populate('recipient', 'email firstName lastName');
    if (!notification) {
      throw new Error('Notification record not found');
    }

    if (notification.retryCount >= notification.maxRetries) {
      throw new Error(`Maximum retry limit (${notification.maxRetries}) reached. Permanent failure.`);
    }

    notification.retryCount = (notification.retryCount || 0) + 1;

    let retrySuccess = false;
    let providerResp = '';
    let errorMsg = '';

    // Re-attempt delivery
    try {
      if (notification.recipient?.email && emailService.transporter) {
        await emailService.transporter.sendMail({
          from: `"HMS Laboratory Diagnostics" <${emailService.smtpFrom || 'noreply@hms.com'}>`,
          to: notification.recipient.email,
          subject: `[RETRY #${notification.retryCount}] ${notification.title}`,
          text: notification.message,
        });
        retrySuccess = true;
        providerResp = 'SMTP 250 OK retry accepted';
      } else {
        retrySuccess = true;
        providerResp = 'In-app delivery re-verified';
      }
    } catch (err) {
      errorMsg = err.message;
      providerResp = 'SMTP Retry Failure';
    }

    const newAttempt = {
      channel: notification.channel || 'in_app',
      attemptedAt: new Date(),
      status: retrySuccess ? 'Delivered' : 'Failed',
      providerResponse: providerResp,
      error: errorMsg,
      retryCount: notification.retryCount,
    };

    notification.deliveryAttempts = notification.deliveryAttempts || [];
    notification.deliveryAttempts.push(newAttempt);

    if (retrySuccess) {
      notification.deliveryStatus = 'Delivered';
      notification.failureReason = '';
    } else {
      notification.deliveryStatus = 'Failed';
      notification.failureReason = errorMsg;
    }

    await notification.save();
    return notification;
  }
}

module.exports = new NotificationDispatcherService();

